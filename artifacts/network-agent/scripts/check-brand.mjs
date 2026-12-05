import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "vite";

const app = new URL("../", import.meta.url);
const exportsDir = new URL("../../docs/brand/introkind/exports/", app);
const manifest = JSON.parse(await readFile(new URL("manifest.json", exportsDir), "utf8"));
const installed = {
  "logo.svg": "logos/introkind-app-icon.svg",
  "favicon.svg": "favicon/favicon.svg",
  "favicon.ico": "favicon/favicon.ico",
  "apple-touch-icon.png": "favicon/apple-touch-icon.png",
  "brand/introkind-lockup-primary.svg": "logos/introkind-lockup-primary.svg",
  "brand/introkind-lockup-inverse.svg": "logos/introkind-lockup-inverse.svg",
  "brand/introkind-social-1200x630.png": "social/introkind-social-1200x630.png",
};
for (const [destination, source] of Object.entries(installed)) {
  const bytes = await readFile(new URL(`public/${destination}`, app));
  const expected = manifest.files.find(file => file.path === source);
  assert.ok(expected, `${source} is an approved export`);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), expected.sha256, destination);
}

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const server = await createServer({
  configFile: new URL("vite.config.ts", app).pathname,
  server: { middlewareMode: true },
  appType: "custom",
});
try {
  const { BrandLogo } = await server.ssrLoadModule("/src/components/brand-logo.tsx");
  const { OrbitMark } = await server.ssrLoadModule("/src/components/bits.tsx");
  const base = process.env.BASE_PATH;
  for (const inverse of [false, true]) {
    const markup = renderToStaticMarkup(React.createElement(BrandLogo, { inverse }));
    assert.ok(markup.includes(`${base}brand/introkind-lockup-${inverse ? "inverse" : "primary"}.svg`));
    assert.ok(markup.includes('alt="Introkind"'));
    assert.ok(markup.includes("h-6"), "Lockup meets the 24px minimum");
    assert.ok(markup.includes("p-3"), "Lockup has 12px clear space");
    assert.ok(!markup.includes("<text"), "Wordmark lettering is not recreated");
  }
  const mark = renderToStaticMarkup(React.createElement(OrbitMark));
  assert.ok(mark.includes(`${base}logo.svg`) && mark.includes('alt="Introkind"'));
  const html = await server.transformIndexHtml("/", await readFile(new URL("index.html", app), "utf8"));
  for (const asset of ["favicon.svg", "favicon.ico", "apple-touch-icon.png", "brand/introkind-social-1200x630.png"]) {
    assert.ok(html.includes(`${base}${asset}`), `${asset} uses the artifact base`);
  }
  assert.ok(!html.includes('rel="canonical"') && !html.includes('property="og:url"'), "Unknown public URLs stay unset");
  const appSource = await readFile(new URL("src/App.tsx", app), "utf8");
  assert.ok(appSource.includes('logoImageUrl: `${window.location.origin}${basePath}/logo.svg`'), "Existing embedded sign-in logo URL is retained");
  for (const page of ["src/pages/landing.tsx", "src/pages/onboarding.tsx", "src/pages/auth.tsx", "src/components/shell.tsx"]) {
    assert.ok((await readFile(new URL(page, app), "utf8")).includes("<BrandLogo"), `${page} uses the shared approved lockup`);
  }
  console.log("Brand checks passed: approved asset hashes, light/dark lockups, sizes, clear space, accessible names, sign-in URL, surfaces and base-aware metadata.");
} finally {
  await server.close();
}
