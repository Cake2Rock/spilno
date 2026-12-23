import { test } from "node:test";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import {
  buildDriveArchive,
  validateDriveFolder,
  sha256,
} from "../../src/server/services/drive-archive.ts";
import { demoData } from "../../src/fixtures/demo-data.ts";
import { DatabaseSync } from "node:sqlite";
import { dailyBackup } from "../../src/server/services/backups.ts";

test("a backup immediately after Kyiv midnight is reused on the same local date", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-02T00:30:00Z") });
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec("CREATE TABLE backups(id TEXT, kind TEXT, created_at TEXT)");
  sql
    .prepare("INSERT INTO backups VALUES(?, ?, ?)")
    .run("existing", "daily", "2026-12-01T22:01:00Z");
  const DB = {
    prepare(query) {
      const statement = sql.prepare(query);
      let args = [];
      return {
        bind(...params) {
          args = params;
          return this;
        },
        first() {
          return statement.get(...args);
        },
      };
    },
  };
  assert.deepEqual(await dailyBackup({ DB }), { alreadyExists: true, date: "2026-12-02" });
});
test("Drive archive has a complete restorable snapshot, dated Kyiv folder, workbook and checksums", async () => {
  const data = demoData();
  const { archive, contents } = await buildDriveArchive(
    data,
    42,
    "2026-10-30T22:00:03.000Z",
    "test-archive",
  );
  assert.equal(archive.date, "2026-10-31");
  assert.equal(archive.folderName, "2026-10-31_00-00-03_Київ");
  assert.equal(archive.files.length, 3);
  const restored = JSON.parse(gunzipSync(contents["spilno-backup.json.gz"]).toString());
  assert.equal(restored.format, "spilno-backup");
  assert.equal(restored.version, 1);
  assert.deepEqual(restored.data, data);
  assert.equal(Buffer.from(contents["attendance.xlsx"]).subarray(0, 2).toString(), "PK");
  for (const file of archive.files) {
    assert.equal(file.size, contents[file.name].length);
    assert.equal(file.sha256, await sha256(contents[file.name]));
  }
  const manifest = JSON.parse(new TextDecoder().decode(contents["manifest.json"]));
  assert.equal(manifest.revision, 42);
  assert.equal(manifest.counts.students, data.students.length);
  assert.equal(manifest.files.length, 2);
  assert.equal(manifest.timezone, "Europe/Kyiv");
  const fileId = "12345678-1234-1234-1234-123456789012";
  data.tasks[0].attachments = [
    { id: fileId, name: "Конспект.pdf", size: 7, sha256: "a".repeat(64) },
  ];
  const withFile = await buildDriveArchive(data, 43, "2026-10-30T22:00:03.000Z", "with-file");
  const attachment = withFile.archive.files.find((f) => f.name === `attachment-${fileId}.bin`);
  assert.equal(attachment.size, 7);
  assert.equal(attachment.sha256, "a".repeat(64));
  const withFileManifest = JSON.parse(new TextDecoder().decode(withFile.contents["manifest.json"]));
  assert.equal(withFileManifest.attachments[0].name, "Конспект.pdf");
  assert.equal(withFileManifest.attachments[0].archiveName, attachment.name);
  assert.throws(() =>
    validateDriveFolder("123456789012", "https://example.com/drive/folders/123456789012"),
  );
  assert.throws(() =>
    validateDriveFolder("123456789012", "https://drive.google.com/drive/folders/anotherfolder"),
  );
  assert.deepEqual(
    validateDriveFolder("123456789012", "https://drive.google.com/drive/folders/123456789012"),
    {
      id: "123456789012",
      url: "https://drive.google.com/drive/folders/123456789012",
    },
  );
});
