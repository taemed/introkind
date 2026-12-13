import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { ZipArchive } from "archiver";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import { getObjectAclPolicy, ObjectPermission } from "../objectAcl";
import { ObjectStorageService } from "../objectStorage";

const storage = new ObjectStorageService();
const text = "Orbit document storage verification. This file contains test data only.";
function pdfFixture() {
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, "0")} 00000 n `).join("\n")}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}
async function docxFixture() {
  const archive = new ZipArchive();
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    output.on("data", chunk => chunks.push(Buffer.from(chunk)));
    output.on("end", () => resolve(Buffer.concat(chunks)));
    output.on("error", reject);
    archive.on("error", reject);
  });
  archive.pipe(output);
  archive.append(`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`, { name: "[Content_Types].xml" });
  archive.append(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`, { name: "_rels/.rels" });
  archive.append(`<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`, { name: "word/document.xml" });
  await archive.finalize();
  return result;
}
test("private signed uploads support TXT, PDF and DOCX extraction and browser CORS", {
  skip: !storage.isConfigured() && "No Replit or R2 object storage configured",
}, async () => {
  const fixtures = [
    { mime: "text/plain", bytes: Buffer.from(text) },
    { mime: "application/pdf", bytes: pdfFixture() },
    { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: await docxFixture() },
  ];
  for (const fixture of fixtures) {
    const uploadUrl = await storage.getObjectEntityUploadURL();
    const objectPath = storage.normalizeObjectEntityPath(uploadUrl);
    const unsignedUrl = new URL(uploadUrl);
    unsignedUrl.search = "";
    const upload = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": fixture.mime }, body: fixture.bytes });
    assert.ok(upload.ok, `Upload failed for ${fixture.mime}: ${upload.status}`);
    const file = await storage.getObjectEntityFile(objectPath);
    try {
      const [metadata] = await file.getMetadata();
      assert.equal(Number(metadata.size), fixture.bytes.length);
      const policy = { owner: "storage-test-owner", visibility: "private" } as const;
      assert.equal(await storage.trySetObjectEntityAclPolicy(uploadUrl, policy), objectPath);
      assert.deepEqual(await getObjectAclPolicy(file), policy);
      assert.ok(await storage.canAccessObjectEntity({ userId: policy.owner, objectFile: file }));
      assert.equal(await storage.canAccessObjectEntity({ userId: "other-owner", objectFile: file, requestedPermission: ObjectPermission.READ }), false);
      const response = await storage.downloadObject(file);
      assert.equal(response.headers.get("content-type"), fixture.mime);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), fixture.bytes);
      const [download] = await file.download();
      assert.deepEqual(download, fixture.bytes);
      let extracted: string;
      if (fixture.mime === "text/plain") extracted = download.toString("utf8");
      else if (fixture.mime === "application/pdf") {
        const parser = new PDFParse({ data: new Uint8Array(download) });
        try { extracted = (await parser.getText()).text; } finally { await parser.destroy(); }
      } else extracted = (await mammoth.extractRawText({ buffer: download })).value;
      assert.ok(extracted.includes(text), `Extraction failed for ${fixture.mime}`);
      const anonymous = await fetch(unsignedUrl);
      assert.ok(!anonymous.ok, "Private file was accessible anonymously");
      const origin = process.env.APP_ORIGIN || (process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : "https://example.com");
      const preflight = await fetch(unsignedUrl, {
        method: "OPTIONS",
        headers: { Origin: origin, "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "content-type" },
      });
      assert.ok(preflight.ok, `Browser upload preflight failed (${preflight.status})`);
      assert.ok(["*", origin].includes(preflight.headers.get("access-control-allow-origin") || ""), "Browser origin is not allowed to upload");
    } finally { await file.delete({ ignoreNotFound: true }); }
    const [exists] = await file.exists();
    assert.equal(exists, false, "Test document was not deleted");
  }
});
