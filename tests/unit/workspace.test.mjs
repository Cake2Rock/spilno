import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchWorkspace,
  mergeSnapshot,
  readWorkspace,
  errorMessage,
  responseStatus,
} from "../../src/shared/api/workspace.ts";

const data = {
  subjects: [],
  teachers: [],
  students: [],
  lessons: [],
  tasks: [],
  semesters: [],
  slots: [],
  attendance: [],
  settings: {},
};
const workspace = {
  data,
  revision: 7,
  role: "visitor",
  journalAllowed: false,
  setupRequired: false,
  ownerLinked: false,
  backupSchedule: null,
};

test("a stale response cannot overwrite newer edits for the same user", () => {
  assert.equal(mergeSnapshot(workspace, { ...workspace, revision: 6 }), workspace);
  const newer = { ...workspace, revision: 8 };
  assert.equal(mergeSnapshot(workspace, newer), newer);
});

test("leaving a manager session drops private attendance even if the revision is lower", () => {
  const manager = {
    ...workspace,
    role: "admin",
    revision: 9,
    journalAllowed: true,
    data: { ...data, attendance: [{ id: "private" }] },
  };
  assert.equal(mergeSnapshot(manager, workspace), workspace);
});

test("a malformed server response never reaches the dashboard", () => {
  assert.deepEqual(readWorkspace(workspace), workspace);
  for (const invalid of [
    null,
    {},
    { ...workspace, role: "unknown" },
    { ...workspace, revision: "7" },
    { ...workspace, data: { ...data, lessons: null } },
    { ...workspace, data: { ...data, settings: [] } },
  ]) {
    assert.throws(() => readWorkspace(invalid), /дані/);
  }
});

test("an unchanged poll reuses the records but updates account and backup settings", () => {
  const { data, ...metadata } = workspace;
  const reply = { ...metadata, unchanged: true, ownerLinked: true, backupSchedule: "00:00" };
  const snapshot = readWorkspace(reply, workspace);
  assert.equal(snapshot.data, data);
  assert.equal(snapshot.ownerLinked, true);
  assert.equal(snapshot.backupSchedule, "00:00");
});

test("a short reply cannot reuse records after a role, access or revision change", () => {
  const { data, ...metadata } = workspace;
  const reply = { ...metadata, unchanged: true };
  assert.throws(() => readWorkspace(reply));
  for (const change of [{ role: "owner" }, { journalAllowed: true }, { revision: 9 }]) {
    assert.throws(() => readWorkspace(reply, { ...workspace, ...change }));
  }
});

test("only a refresh with a previous snapshot sends a revision to the workspace API", async (t) => {
  const { data, ...metadata } = workspace;
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/data");
    requests.push(new Headers(options.headers).get("X-Spilno-Snapshot"));
    return Response.json(requests.length === 1 ? workspace : { ...metadata, unchanged: true });
  });
  const first = await fetchWorkspace();
  const second = await fetchWorkspace(first);
  assert.deepEqual(requests, [null, "visitor:7"]);
  assert.equal(second.data, first.data);
});

test("a failed request preserves the API error and status for the dashboard", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "Сеанс завершено" }, { status: 401 }),
  );
  await assert.rejects(fetchWorkspace(), (error) => {
    assert.equal(responseStatus(error), 401);
    assert.equal(errorMessage(error), "Сеанс завершено");
    return true;
  });
});
