import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { gzipSync, gunzipSync } from "node:zlib";
import { demoData } from "../../src/fixtures/demo-data.ts";
import { validateEntity } from "../../src/domain/validation.ts";
import { planChange } from "../../src/server/commands/index.ts";
import { routes } from "../../src/server/http/routes.ts";
import { mutate, readSnapshot } from "../../src/server/repositories/records.ts";
import { restoreBackup } from "../../src/server/routes/backups.ts";
import { getData } from "../../src/server/routes/data.ts";
import { handleMcp } from "../../src/server/mcp.ts";
import { newSession } from "../../src/server/security/session.ts";
import { downloadDeadlineFile } from "../../src/server/routes/files.ts";
import { attendanceXlsx } from "../../src/server/services/journal-export.ts";

// Use the application schema and SQL. Only the D1 and object store adapters are local.
function storage(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec(
    readFileSync(new URL("../../drizzle/0000_slim_fantastic_four.sql", import.meta.url), "utf8"),
  );
  const DB = {
    prepare(query) {
      const statement = sql.prepare(query);
      let args = [];
      return {
        bind(...values) {
          args = values;
          return this;
        },
        first: () => statement.get(...args),
        run: () => ({ meta: statement.run(...args) }),
        execute: () =>
          query.startsWith("SELECT")
            ? { results: statement.all(...args) }
            : { meta: statement.run(...args) },
      };
    },
    batch: (statements) => statements.map((statement) => statement.execute()),
  };
  const objects = new Map();
  const BUCKET = {
    put: (key, value) => objects.set(key, new Blob([value])),
    get: (key) => objects.get(key),
  };
  return { env: { DB, BUCKET }, objects };
}

test("only an owner session grants access to backup tools", async (t) => {
  const { env } = storage(t);
  async function status(role, origin = "http://localhost") {
    const url = "http://localhost/mcp";
    const cookie = await newSession(new Request(url), env, role);
    const request = new Request(url, {
      method: "POST",
      headers: { Cookie: cookie.split(";")[0], Origin: origin },
      body: JSON.stringify({ id: 1, method: "tools/call", params: { name: "backup_status" } }),
    });
    const response = await handleMcp(request, env);
    return (await response.json()).result;
  }
  assert.equal((await status("admin")).isError, true);
  assert.equal((await status("owner", "https://example.invalid")).isError, true);
  assert.deepEqual(JSON.parse((await status("owner")).content[0].text), { lastBackup: null });
});

test("the manager's manual backup route returns an ID for a downloadable workspace snapshot", async (t) => {
  const { env, objects } = storage(t);
  const { data } = await readSnapshot(env);
  async function requestRoute(method, path) {
    const request = new Request("https://example.org/api/" + path, { method });
    const context = { env, request, path, url: new URL(request.url) };
    const route = routes.find((candidate) => candidate.matches(context));
    assert.equal(route?.access, "manager", method + " /api/" + path);
    return route.handle(context);
  }
  const created = await (await requestRoute("POST", "backup")).json();
  assert.equal(created.kind, "manual");
  assert.ok(created.id);
  assert.equal(objects.size, 1);
  const file = await requestRoute("GET", "backup/" + created.id);
  assert.equal(file.headers.get("content-type"), "application/gzip");
  const archive = JSON.parse(gunzipSync(await file.arrayBuffer()).toString());
  assert.equal(archive.format, "spilno-backup");
  assert.deepEqual(archive.data, data);
});

test("demo lessons and linked deadlines stay valid on each semester boundary", (t) => {
  t.mock.timers.enable({ apis: ["Date"] });
  for (const date of ["2026-01-01", "2026-08-31", "2026-09-01", "2026-12-31", "2027-01-02"]) {
    t.mock.timers.setTime(Date.parse(date + "T12:00:00Z"));
    const data = demoData();
    for (const lesson of data.lessons) validateEntity("lessons", lesson, data);
    assert.deepEqual(
      data.tasks.map(
        (task) => data.lessons.find((lesson) => lesson.id === task.lessonId)?.subjectId,
      ),
      ["s1", "s2", "s3"],
    );
  }
});

async function withDeadlines(t) {
  const { env, objects } = storage(t);
  const { revision } = await readSnapshot(env);
  const tasks = ["hidden", "published"].map((id) => ({
    kind: "tasks",
    value: {
      id,
      classroomSource: { hidden: id === "hidden" },
      attachments: [{ id, name: id + ".txt" }],
    },
  }));
  for (const { value } of tasks) {
    objects.set("deadline-files/" + value.id, { body: value.id, size: value.id.length });
  }
  await mutate(env, revision, tasks);
  return env;
}

test("the guest API excludes withdrawn work, absences and OCR rules but retains published work", async (t) => {
  const env = await withDeadlines(t);
  const before = await readSnapshot(env);
  const mark = { id: "mark", status: "absent" };
  const settings = { ...before.data.settings, ocrRules: [{ label: "Nickname" }] };
  await mutate(env, before.revision, [{ kind: "attendance", value: mark }], settings);
  const response = await getData({ env, request: new Request("https://example.org/api/data") });
  const { data, role } = await response.json();
  assert.equal(role, "visitor");
  assert.deepEqual(data.attendance, []);
  assert.equal(data.settings.ocrRules, undefined);
  assert.equal(
    data.tasks.some((task) => task.id === "hidden"),
    false,
  );
  assert.equal(
    data.tasks.some((task) => task.id === "published"),
    true,
  );
  const full = await readSnapshot(env);
  assert.deepEqual(full.data.attendance, [mark]);
  assert.deepEqual(full.data.settings.ocrRules, settings.ocrRules);
  assert.equal(
    full.data.tasks.some((task) => task.id === "hidden"),
    true,
  );
});

test("Excel for a single selected meeting excludes other time slots and subject sheets", () => {
  const data = demoData();
  const first = data.lessons[0];
  data.lessons = [first, { ...first, id: "second", start: "20:00", end: "21:20" }];
  const workbook = new TextDecoder().decode(attendanceXlsx(data, { lesson: first.id }));
  assert.ok(workbook.includes(first.start + "–" + first.end));
  assert.doesNotMatch(workbook, /20:00–21:20/);
  assert.equal(workbook.match(/<sheet name=/g)?.length, 1);
});

test("an old public file link stops working when Classroom withdraws the task", async (t) => {
  const env = await withDeadlines(t);
  const download = (id) =>
    downloadDeadlineFile({
      env,
      url: new URL(`https://example.org/api/deadline-file?task=${id}&file=${id}`),
    });
  assert.equal(await (await download("published")).text(), "published");
  await assert.rejects(download("hidden"), { status: 404 });
});

function restore(env, data, revision) {
  const request = new Request("https://example.org/api/restore", {
    method: "POST",
    headers: revision === undefined ? {} : { "x-revision": String(revision) },
    body: gzipSync(JSON.stringify({ format: "spilno-backup", version: 1, data })),
  });
  return restoreBackup({ request, env });
}

test("missing and stale revisions do not create safety backups or modify the workspace", async (t) => {
  const { env, objects } = storage(t);
  const before = await readSnapshot(env);
  await assert.rejects(restore(env, demoData()), { status: 400 });
  await assert.rejects(restore(env, demoData(), before.revision + 1), { status: 409 });
  assert.equal(objects.size, 0);
  assert.deepEqual(await readSnapshot(env), before);
});

test("malformed backups are rejected before storage and a valid archive restores with a safety copy", async (t) => {
  const { env, objects } = storage(t);
  const before = await readSnapshot(env);
  for (const invalid of [
    { settings: "broken" },
    { settings: { ...before.data.settings, group: {} } },
    { students: [null] },
    { teachers: [{ id: 5, name: "Викладач" }] },
    { lessons: null },
  ]) {
    await assert.rejects(restore(env, { ...before.data, ...invalid }, before.revision), {
      status: 400,
    });
  }
  assert.equal(objects.size, 0);
  assert.deepEqual(await readSnapshot(env), before);
  const changed = structuredClone(before.data);
  changed.settings.group = "Нова група";
  await restore(env, changed, before.revision);
  assert.equal(objects.size, 1);
  assert.deepEqual(await readSnapshot(env), { data: changed, revision: before.revision + 1 });
});

test("required setting names cannot be cleared with spaces", () => {
  const data = demoData();
  const update = (value) => planChange({ action: "settings", value }, data);
  assert.throws(() => update({ group: "   ", faculty: "Факультет" }), /групи/);
  assert.throws(() => update({ group: "Група", faculty: "   " }), /факультету/);
  assert.equal(update({ group: " Група ", faculty: "Факультет" }).settings.group, "Група");
});
