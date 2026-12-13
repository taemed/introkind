import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";

async function listen(t: TestContext, enabled: boolean, basePath = "/workspace/") {
  const dist = await mkdtemp(join(tmpdir(), "introkind-web-"));
  t.after(() => rm(dist, { recursive: true, force: true }));
  await Promise.all([
    writeFile(join(dist, "index.html"), "<h1>SPA fixture</h1>"),
    writeFile(join(dist, "main.js"), "/* static fixture */"),
  ]);
  const env = {
    SERVE_WEB: String(enabled),
    WEB_DIST_DIR: dist,
    BASE_PATH: basePath,
    CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from("fixture.clerk.accounts.dev$").toString("base64")}`,
    CLERK_SECRET_KEY: "sk_test_fixture",
    LOG_LEVEL: "silent",
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  const modulePath = `./app.ts?serveWeb=${enabled}&basePath=${encodeURIComponent(basePath)}`;
  const { default: app } = await import(modulePath) as typeof import("./app");
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${address.port}${path}`, init);
}

test("SERVE_WEB serves static assets and SPA routes without capturing API requests", async t => {
  const request = await listen(t, true);
  const asset = await request("/workspace/main.js");
  assert.equal(asset.status, 200);
  assert.equal(await asset.text(), "/* static fixture */");
  const page = await request("/workspace/settings/deep-link");
  assert.equal(page.status, 200);
  assert.equal(await page.text(), "<h1>SPA fixture</h1>");
  const health = await request("/api/healthz");
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });
  for (const [path, init] of [
    ["/api/missing", {}],
    ["/api?test=1", {}],
    ["/workspace/settings", { method: "POST" }],
  ] as const) {
    const response = await request(path, init);
    assert.equal(response.status, 404);
    assert.doesNotMatch(await response.text(), /SPA fixture/);
  }
});

test("SERVE_WEB supports an /apiary/ base path", async t => {
  const request = await listen(t, true, "/apiary/");
  const asset = await request("/apiary/main.js");
  assert.equal(asset.status, 200);
  assert.equal(await asset.text(), "/* static fixture */");
  const page = await request("/apiary/settings/deep-link");
  assert.equal(page.status, 200);
  assert.equal(await page.text(), "<h1>SPA fixture</h1>");
});

test("without SERVE_WEB, Express stays API-only", async t => {
  const request = await listen(t, false);
  assert.equal((await request("/workspace/main.js")).status, 404);
  assert.equal((await request("/api/healthz")).status, 200);
});
