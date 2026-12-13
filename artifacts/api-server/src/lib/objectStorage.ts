import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Storage } from '@google-cloud/storage';

import {
  ACL_POLICY_METADATA_KEY,
  canAccessObject,
  getObjectAclPolicy,
  ObjectAclPolicy,
  ObjectPermission,
  R2_ACL_POLICY_METADATA_KEY,
  setObjectAclPolicy,
} from './objectAcl';

const REPLIT_SIDECAR_ENDPOINT = 'http://127.0.0.1:1106';

export const objectStorageClient = new Storage({
  credentials: {
    audience: 'replit',
    subject_token_type: 'access_token',
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: 'external_account',
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: 'json',
        subject_token_field_name: 'access_token',
      },
    },
    universe_domain: 'googleapis.com',
  },
  projectId: '',
});

export class ObjectNotFoundError extends Error {
  constructor() {
    super('Object not found');
    this.name = 'ObjectNotFoundError';
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

interface ObjectMetadata {
  size?: string | number;
  contentType?: string;
  metadata?: Record<string, string | boolean | number | null>;
}

export interface StorageObjectFile {
  readonly name: string;
  exists(): Promise<[boolean]>;
  getMetadata(): Promise<[ObjectMetadata, ...unknown[]]>;
  setMetadata(options: { metadata: Record<string, string> }): Promise<unknown>;
  download(): Promise<[Buffer]>;
  createReadStream(): Readable;
  delete(options?: { ignoreNotFound?: boolean }): Promise<unknown>;
}

function isS3ObjectNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (
    ('name' in error && (error.name === 'NotFound' || error.name === 'NoSuchKey')) ||
    ('$metadata' in error && (error.$metadata as { httpStatusCode?: number } | undefined)?.httpStatusCode === 404)
  );
}

class R2ObjectFile implements StorageObjectFile {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
    readonly name: string,
  ) {}

  private get object() {
    return { Bucket: this.bucket, Key: this.name };
  }

  private head() {
    return this.client.send(new HeadObjectCommand(this.object));
  }

  async exists(): Promise<[boolean]> {
    try {
      await this.head();
      return [true];
    } catch (error) {
      if (isS3ObjectNotFound(error)) return [false];
      throw error;
    }
  }

  async getMetadata(): Promise<[ObjectMetadata]> {
    const { ContentLength, ContentType, Metadata } = await this.head();
    return [{ size: ContentLength, contentType: ContentType, metadata: Metadata }];
  }

  async setMetadata({ metadata }: { metadata: Record<string, string> }): Promise<void> {
    const head = await this.head();
    const replacement = { ...head.Metadata };
    for (const [key, value] of Object.entries(metadata)) {
      replacement[key === ACL_POLICY_METADATA_KEY ? R2_ACL_POLICY_METADATA_KEY : key.toLowerCase()] = value;
    }
    const source = [this.bucket, ...this.name.split('/')].map(encodeURIComponent).join('/');
    await this.client.send(new CopyObjectCommand({
      ...this.object,
      CopySource: source,
      MetadataDirective: 'REPLACE',
      Metadata: replacement,
      ContentType: head.ContentType,
      CacheControl: head.CacheControl,
      ContentDisposition: head.ContentDisposition,
      ContentEncoding: head.ContentEncoding,
      ContentLanguage: head.ContentLanguage,
      Expires: head.Expires,
    }));
  }

  private async getBody() {
    const { Body } = await this.client.send(new GetObjectCommand(this.object));
    if (!Body) throw new Error('Storage did not return an object body.');
    return Body;
  }

  async download(): Promise<[Buffer]> {
    return [Buffer.from(await (await this.getBody()).transformToByteArray())];
  }

  createReadStream(): Readable {
    const body = () => this.getBody();
    return Readable.from((async function* () {
      yield* (await body()) as Readable;
    })());
  }

  async delete({ ignoreNotFound }: { ignoreNotFound?: boolean } = {}): Promise<void> {
    try {
      await this.client.send(new DeleteObjectCommand(this.object));
    } catch (error) {
      if (!ignoreNotFound || !isS3ObjectNotFound(error)) throw error;
    }
  }
}

function configureR2() {
  const { REPL_ID, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (REPL_ID || !R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) return;

  const host = `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  return {
    host,
    bucket: R2_BUCKET,
    client: new S3Client({
      region: 'auto',
      endpoint: `https://${host}`,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
      forcePathStyle: true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
    }),
  };
}

export class ObjectStorageService {
  private readonly r2 = configureR2();

  isConfigured(): boolean {
    return Boolean(this.r2 || process.env.PRIVATE_OBJECT_DIR);
  }

  getPublicObjectSearchPaths(): Array<string> {
    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || '';
    const paths = Array.from(
      new Set(
        pathsStr
          .split(',')
          .map((path) => path.trim())
          .filter((path) => path.length > 0),
      ),
    );
    if (paths.length === 0) {
      throw new Error(
        "PUBLIC_OBJECT_SEARCH_PATHS not set. Create a bucket in 'Object Storage' " +
          'tool and set PUBLIC_OBJECT_SEARCH_PATHS env var (comma-separated paths).',
      );
    }
    return paths;
  }

  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || '';
    if (!dir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          'tool and set PRIVATE_OBJECT_DIR env var.',
      );
    }
    return dir;
  }

  async searchPublicObject(filePath: string): Promise<StorageObjectFile | null> {
    for (const searchPath of this.getPublicObjectSearchPaths()) {
      const fullPath = `${searchPath}/${filePath}`;

      const { bucketName, objectName } = parseObjectPath(fullPath);
      const bucket = objectStorageClient.bucket(bucketName);
      const file = bucket.file(objectName);

      const [exists] = await file.exists();
      if (exists) {
        return file;
      }
    }

    return null;
  }

  async downloadObject(
    file: StorageObjectFile,
    cacheTtlSec: number = 3600,
  ): Promise<Response> {
    const [metadata] = await file.getMetadata();
    const aclPolicy = await getObjectAclPolicy(file);
    const isPublic = aclPolicy?.visibility === 'public';

    const nodeStream = file.createReadStream();
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    const headers: Record<string, string> = {
      'Content-Type':
        metadata.contentType || 'application/octet-stream',
      'Cache-Control': `${isPublic ? 'public' : 'private'}, max-age=${cacheTtlSec}`,
    };
    if (metadata.size) {
      headers['Content-Length'] = String(metadata.size);
    }

    return new Response(webStream, { headers });
  }

  async getObjectEntityUploadURL(): Promise<string> {
    const key = `uploads/${randomUUID()}`;
    if (this.r2) {
      return getSignedUrl(
        this.r2.client,
        new PutObjectCommand({ Bucket: this.r2.bucket, Key: key }),
        { expiresIn: 900 },
      );
    }

    const fullPath = `${this.getPrivateObjectDir()}/${key}`;
    const { bucketName, objectName } = parseObjectPath(fullPath);

    return signObjectURL({
      bucketName,
      objectName,
      method: 'PUT',
      ttlSec: 900,
    });
  }

  async getObjectEntityFile(objectPath: string): Promise<StorageObjectFile> {
    const prefix = '/objects/';
    if (!objectPath.startsWith(prefix)) {
      throw new ObjectNotFoundError();
    }

    const entityId = objectPath.slice(prefix.length);
    if (!entityId) throw new ObjectNotFoundError();
    const objectFile = this.r2
      ? new R2ObjectFile(this.r2.client, this.r2.bucket, entityId)
      : this.getReplitObjectEntityFile(entityId);
    const [exists] = await objectFile.exists();
    if (!exists) {
      throw new ObjectNotFoundError();
    }
    return objectFile;
  }

  private getReplitObjectEntityFile(entityId: string): StorageObjectFile {
    const objectEntityPath = `${this.getPrivateObjectDir().replace(/\/$/, '')}/${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    return objectStorageClient.bucket(bucketName).file(objectName);
  }

  normalizeObjectEntityPath(rawPath: string): string {
    if (this.r2) {
      if (!rawPath.startsWith('https://')) return rawPath;
      const url = new URL(rawPath);
      const bucketPrefix = `/${this.r2.bucket}/`;
      if (url.host === this.r2.host && url.pathname.startsWith(bucketPrefix)) {
        return `/objects/${decodeURIComponent(url.pathname.slice(bucketPrefix.length))}`;
      }
      if (url.host === `${this.r2.bucket}.${this.r2.host}`) {
        return `/objects/${decodeURIComponent(url.pathname.slice(1))}`;
      }
      return rawPath;
    }

    if (!rawPath.startsWith('https://storage.googleapis.com/')) {
      return rawPath;
    }

    const url = new URL(rawPath);
    const rawObjectPath = url.pathname;

    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir.endsWith('/')) {
      objectEntityDir = `${objectEntityDir}/`;
    }

    if (!rawObjectPath.startsWith(objectEntityDir)) {
      return rawObjectPath;
    }

    const entityId = rawObjectPath.slice(objectEntityDir.length);
    return `/objects/${entityId}`;
  }

  async trySetObjectEntityAclPolicy(
    rawPath: string,
    aclPolicy: ObjectAclPolicy,
  ): Promise<string> {
    const normalizedPath = this.normalizeObjectEntityPath(rawPath);
    if (!normalizedPath.startsWith('/')) {
      return normalizedPath;
    }

    const objectFile = await this.getObjectEntityFile(normalizedPath);
    await setObjectAclPolicy(objectFile, aclPolicy);
    return normalizedPath;
  }

  async canAccessObjectEntity({
    userId,
    objectFile,
    requestedPermission,
  }: {
    userId?: string;
    objectFile: StorageObjectFile;
    requestedPermission?: ObjectPermission;
  }): Promise<boolean> {
    return canAccessObject({
      userId,
      objectFile,
      requestedPermission: requestedPermission ?? ObjectPermission.READ,
    });
  }
}

function parseObjectPath(path: string): {
  bucketName: string;
  objectName: string;
} {
  if (!path.startsWith('/')) {
    path = `/${path}`;
  }
  const pathParts = path.split('/');
  if (pathParts.length < 3) {
    throw new Error('Invalid path: must contain at least a bucket name');
  }

  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join('/');

  return {
    bucketName,
    objectName,
  };
}

async function signObjectURL({
  bucketName,
  objectName,
  method,
  ttlSec,
}: {
  bucketName: string;
  objectName: string;
  method: 'GET' | 'PUT' | 'DELETE' | 'HEAD';
  ttlSec: number;
}): Promise<string> {
  const request = {
    bucket_name: bucketName,
    object_name: objectName,
    method,
    expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
  };
  const response = await fetch(
    `${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!response.ok) {
    throw new Error(
      `Failed to sign object URL, errorcode: ${response.status}, ` +
        `make sure you're running on Replit`,
    );
  }

  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("signed_url" in result) || typeof result.signed_url !== "string") {
    throw new Error("Storage did not return a valid signed upload URL.");
  }
  return result.signed_url;
}
