import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { guest, page, signedIn } from "./local-client.mjs";
import { checkLessonFlow } from "./lesson-flow.mjs";

const login = "report_admin",
  ownerLogin = "report_owner",
  password = "local-report-demo-2026";
const vars = parseEnv(readFileSync(".dev.vars.example", "utf8"));
const maintenanceHeaders = { "X-Spilno-Backup-Token": vars.BACKUP_SERVICE_TOKEN };

let checks = 0;
function pass(label) {
  checks++;
  console.log(`OK ${label}`);
}

async function checkPublicPages() {
  assert.match(await page("/"), /Спільно — тестовий простір/, "Expected the staging build");
  for (const path of ["/privacy", "/terms"]) assert.match(await page(path), /Спільно|спільно/);
  pass("home page and public legal pages render");
}

async function checkVisitor() {
  const { json } = await guest("data");
  assert.equal(json.role, "visitor");
  assert.equal(json.journalAllowed, false);
  assert.equal(json.data.settings.ocrRules, undefined);
  assert.deepEqual(json.data.attendance, []);
  await guest("change", { body: { action: "settings", value: {} }, status: 401 });
  await guest("analytics", { status: 403 });
  await guest("backups", { status: 401 });
  pass("visitor cannot manage records, read the journal, access backups or analytics");
  const poll = async (role, revision) =>
    (await guest("data", { headers: { "X-Spilno-Snapshot": role + ":" + revision } })).json;
  const same = await poll("visitor", json.revision);
  assert.equal(same.unchanged, true);
  assert.equal(same.data, undefined);
  assert.equal(same.role, "visitor");
  const outOfDate = await poll("visitor", json.revision - 1);
  assert.deepEqual(outOfDate.data, json.data);
  const signedOut = await poll("admin", json.revision);
  assert.equal(signedOut.role, "visitor");
  assert.deepEqual(signedOut.data.attendance, []);
  assert.deepEqual(signedOut.data, json.data);
  pass("polling skips unchanged records and reloads on changes to revision or role");
  assert.equal(json.setupRequired, true, "Integration tests require a fresh database");
}

async function signInAdmin() {
  const account = await guest("setup", {
    body: { login, password, setupKey: vars.INITIAL_SETUP_KEY },
  });
  await signedIn(account)("logout", { body: {} });
  return signedIn(await guest("login", { body: { login, password } }));
}

async function checkAdmin(admin) {
  const { json } = await admin("data");
  assert.equal(json.role, "admin");
  assert.equal(json.ownerLinked, false);
  assert.equal(json.journalAllowed, true);
  await admin("analytics", { status: 403 });
  await admin("maintenance", { status: 403 });
  const invalidClassroom = await admin("classroom/config", {
    body: { clientId: "invalid" },
    status: 400,
  });
  assert.match(invalidClassroom.json.error, /OAuth Client ID/);
  pass("monitor setup/login, role separation and Classroom configuration validation");
  await admin("change", {
    body: { action: "settings", value: {} },
    headers: { Origin: "https://example.invalid" },
    status: 403,
  });
  pass("cross-origin writes are rejected");
  return json;
}

async function checkDailyBackup(admin) {
  const { json: config } = await admin("backups");
  assert.equal(
    config.mirrorConfigured,
    false,
    "Disable external mirrors before testing local backups",
  );
  const daily = () =>
    guest("maintenance", { headers: maintenanceHeaders, body: { action: "daily" } });
  const triggers = await Promise.all([daily(), daily()]);
  const kyiv = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Kyiv" });
  const kyivDate = (time) => kyiv.format(new Date(time));
  const dates = new Set(
    triggers.map(({ json: { result } }) => result.date ?? kyivDate(result.createdAt)),
  );
  const { backups } = (await admin("backups")).json;
  // If the two calls straddled Kyiv midnight, verify each affected day separately.
  for (const date of dates) {
    const matches = backups.filter(
      (backup) => backup.kind === "daily" && kyivDate(backup.createdAt) === date,
    );
    assert.equal(matches.length, 1, "concurrent triggers must share one backup per Kyiv day");
    const archive = (await admin("backup/" + matches[0].id)).response;
    const restored = await new Response(
      archive.body.pipeThrough(new DecompressionStream("gzip")),
    ).json();
    assert.equal(restored.format, "spilno-backup");
    assert.equal(restored.version, 1);
    assert.equal(kyivDate(restored.createdAt), date);
    assert(restored.data.subjects.length > 0);
    assert(Array.isArray(restored.data.lessons));
  }
  pass("repeated daily backup produces one downloadable archive per Kyiv day");
}

async function signInOwner() {
  const body = { login: ownerLogin, password };
  const { json } = await guest("maintenance", {
    body: { action: "owner-invite" },
    headers: maintenanceHeaders,
  });
  return signedIn(await guest("owner-setup", { body: { ...body, invite: json.invite } }));
}

async function checkOwner(admin) {
  const owner = await signInOwner();
  let headers;
  try {
    const { json } = await owner("data");
    assert.equal(json.role, "owner");
    assert.equal(json.ownerLinked, true);
    assert.equal(json.journalAllowed, true);
    headers = { "X-Spilno-Snapshot": "owner:" + json.revision };
    assert.equal((await owner("data", { headers })).json.unchanged, true);
    const analytics = async () => (await owner("analytics?days=7")).json;
    const scheduleViews = ({ pages }) => pages.find(({ page }) => page === "schedule")?.views ?? 0;
    const before = await analytics();
    const body = { page: "schedule", entry: true };
    await guest("analytics/event", { body });
    await admin("analytics/event", { body });
    await owner("analytics/event", { body });
    const after = await analytics();
    assert.equal(scheduleViews(after), scheduleViews(before) + 1);
    assert.equal(after.views, before.views + 1);
    assert.equal(after.entries, before.entries + 1);
    pass("owner inherits management, analytics counts visitor traffic and excludes managers");
  } finally {
    await owner("logout", { body: {} });
  }
  await owner("analytics", { status: 403 });
  const { json: signedOut } = await owner("data", { headers });
  assert.equal(signedOut.role, "visitor");
  assert.deepEqual(signedOut.data.attendance, []);
  pass("logout invalidates the owner session on the server");
}

await checkPublicPages();
await checkVisitor();
const admin = await signInAdmin();
try {
  const initial = await checkAdmin(admin);
  await checkLessonFlow(admin, initial, pass);
  await checkDailyBackup(admin);
  await checkOwner(admin);
} finally {
  await admin("logout", { body: {} });
}
console.log(`Passed ${checks} HTTP integration scenarios. Isolated local copy.`);
