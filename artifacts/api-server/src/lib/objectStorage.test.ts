import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test, { type TestContext } from 'node:test';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getObjectAclPolicy } from './objectAcl';
import { ObjectNotFoundError, ObjectStorageService } from './objectStorage';

function setupR2(t: TestContext) {
  const env = {
    R2_ACCOUNT_ID: 'test-account',
    R2_ACCESS_KEY_ID: 'test-key',
    R2_SECRET_ACCESS_KEY: 'test-secret',
    R2_BUCKET: 'private-bucket',
    REPL_ID: undefined,
    PRIVATE_OBJECT_DIR: undefined,
  };
  for (const [key, value] of Object.entries(env)) {
    const original = process.env[key];
    t.after(() => {
      if (original === undefined) delete process.env[key];
      else process.env[key] = original;
    });
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test('R2 signs browser PUTs and normalizes both URL styles for its bucket', async t => {
  setupR2(t);
  const storage = new ObjectStorageService();
  assert.equal(storage.isConfigured(), true);
  const uploadUrl = await storage.getObjectEntityUploadURL();
  const url = new URL(uploadUrl);
  assert.equal(url.host, 'test-account.r2.cloudflarestorage.com');
  assert.equal(url.searchParams.get('X-Amz-Expires'), '900');
  assert.equal(url.searchParams.has('x-amz-checksum-crc32'), false);
  const path = storage.normalizeObjectEntityPath(uploadUrl);
  assert.match(path, /^\/objects\/uploads\/[a-f0-9-]{36}$/);
  assert.equal(storage.normalizeObjectEntityPath(`https://private-bucket.${url.host}${url.pathname.slice('/private-bucket'.length)}`), path);
  const foreignUrl = `https://${url.host}/other-bucket/uploads/example`;
  assert.equal(storage.normalizeObjectEntityPath(foreignUrl), foreignUrl);
});

test('Replit uses its sidecar and partial R2 configuration does not enable uploads', async t => {
  setupR2(t);
  delete process.env.R2_SECRET_ACCESS_KEY;
  const unconfigured = new ObjectStorageService();
  assert.equal(unconfigured.isConfigured(), false);
  await assert.rejects(unconfigured.getObjectEntityUploadURL(), /PRIVATE_OBJECT_DIR not set/);

  process.env.R2_SECRET_ACCESS_KEY = 'test-secret';
  process.env.REPL_ID = 'test-repl';
  process.env.PRIVATE_OBJECT_DIR = '/gcs-bucket/private';
  const storage = new ObjectStorageService();
  assert.equal(storage.isConfigured(), true);
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'http://127.0.0.1:1106/object-storage/signed-object-url');
    const payload = JSON.parse(String(init.body));
    assert.equal(payload.bucket_name, 'gcs-bucket');
    assert.equal(payload.method, 'PUT');
    return Response.json({ signed_url: `https://storage.googleapis.com/gcs-bucket/${payload.object_name}?signed` });
  });
  assert.match(storage.normalizeObjectEntityPath(await storage.getObjectEntityUploadURL()), /^\/objects\/uploads\/[a-f0-9-]{36}$/);
});

test('R2 keeps existing metadata, enforces ACL ownership, and streams object bytes', async t => {
  setupR2(t);
  const bytes = Buffer.from('storage test');
  let metadata: Record<string, string> = { fixture: 'document' };
  t.mock.method(S3Client.prototype, 'send', async (command: unknown) => {
    if (command instanceof HeadObjectCommand) {
      assert.deepEqual(command.input, { Bucket: 'private-bucket', Key: 'uploads/test' });
      return { ContentType: 'text/plain', ContentLength: bytes.length, Metadata: metadata };
    }
    if (command instanceof CopyObjectCommand) {
      assert.equal(command.input.CopySource, 'private-bucket/uploads/test');
      assert.equal(command.input.MetadataDirective, 'REPLACE');
      assert.equal(command.input.ContentType, 'text/plain');
      metadata = command.input.Metadata!;
      return {};
    }
    if (command instanceof GetObjectCommand) {
      return { Body: Object.assign(Readable.from([bytes]), { transformToByteArray: async () => bytes }) };
    }
    assert.fail('Unexpected S3 command');
  });
  const storage = new ObjectStorageService();
  const path = '/objects/uploads/test';
  const policy = { owner: 'test-owner', visibility: 'private' } as const;
  assert.equal(await storage.trySetObjectEntityAclPolicy(path, policy), path);
  assert.deepEqual(metadata, { fixture: 'document', aclpolicy: JSON.stringify(policy) });
  const file = await storage.getObjectEntityFile(path);
  assert.deepEqual(await getObjectAclPolicy(file), policy);
  assert.equal(await storage.canAccessObjectEntity({ objectFile: file, userId: policy.owner }), true);
  assert.equal(await storage.canAccessObjectEntity({ objectFile: file, userId: 'other-owner' }), false);
  assert.deepEqual(await file.download(), [bytes]);
  const response = await storage.downloadObject(file);
  assert.equal(response.headers.get('cache-control'), 'private, max-age=3600');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
});

test('R2 distinguishes missing objects from backend errors', async t => {
  setupR2(t);
  let missing = false;
  const denied = new Error('Access denied');
  t.mock.method(S3Client.prototype, 'send', async (command: unknown) => {
    if (command instanceof HeadObjectCommand) {
      if (command.input.Key === 'uploads/denied') throw denied;
      if (missing) throw Object.assign(new Error(), { $metadata: { httpStatusCode: 404 } });
      return {};
    }
    if (command instanceof DeleteObjectCommand) {
      if (missing) throw Object.assign(new Error(), { name: 'NoSuchKey' });
      missing = true;
      return {};
    }
    assert.fail('Unexpected S3 command');
  });
  const storage = new ObjectStorageService();
  const path = '/objects/uploads/test';
  const file = await storage.getObjectEntityFile(path);
  assert.equal(await getObjectAclPolicy(file), null);
  await file.delete();
  assert.deepEqual(await file.exists(), [false]);
  await file.delete({ ignoreNotFound: true });
  await assert.rejects(file.delete(), { name: 'NoSuchKey' });
  await assert.rejects(storage.getObjectEntityFile(path), ObjectNotFoundError);
  await assert.rejects(storage.getObjectEntityFile('/objects/'), ObjectNotFoundError);
  await assert.rejects(storage.getObjectEntityFile('/objects/uploads/denied'), denied);
});
