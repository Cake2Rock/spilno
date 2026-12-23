import { test } from "node:test";
import assert from "node:assert/strict";
import { canManage, isOwner } from "../../src/domain/access.ts";
import { summarizeAnalytics, validAnalyticsEvent } from "../../src/domain/analytics.ts";
test("the owner inherits management while only the owner may read analytics", () => {
  assert.equal(canManage("owner"), true);
  assert.equal(canManage("admin"), true);
  for (const role of ["visitor", undefined, "OWNER", "administrator"])
    assert.equal(canManage(role), false);
  assert.equal(isOwner("owner"), true);
  assert.equal(isOwner("admin"), false);
});
test("analytics accepts only known pages and an explicit entry flag", () => {
  assert.equal(validAnalyticsEvent({ page: "overview", entry: true }), true);
  for (const v of [
    null,
    { page: "__proto__", entry: true },
    { page: "unknown", entry: false },
    { page: "overview", entry: "yes" },
  ])
    assert.equal(validAnalyticsEvent(v), false);
});
test("analytics fills missing Kyiv calendar days and keeps visits separate from views", () => {
  const stats = summarizeAnalytics(
    [
      { key: "analytics:2026-11-12:overview", value: '{"views":4,"entries":2}' },
      { key: "analytics:2026-11-13:schedule", value: '{"views":3,"entries":1}' },
    ],
    "2026-11-13",
    3,
  );
  assert.equal(stats.views, 7);
  assert.equal(stats.entries, 3);
  assert.equal(stats.days.length, 3);
  assert.deepEqual(stats.days[0], { date: "2026-11-11", views: 0, entries: 0 });
  assert.equal(stats.pages[0].page, "overview");
  assert.equal(stats.pages[0].views, 4);
});
