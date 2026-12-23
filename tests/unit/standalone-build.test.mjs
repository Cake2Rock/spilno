import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

test("the offline OCR runtime matches its pinned asset hashes after checkout", async () => {
  const root = new URL("../../public/ocr-ppv5/v1/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", root), "utf8"));
  assert.ok(manifest.length > 0);
  for (const { file, sha256 } of manifest) {
    const bytes = await readFile(new URL(file, root));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  }
});
