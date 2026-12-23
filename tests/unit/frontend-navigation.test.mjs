import test from "node:test";
import assert from "node:assert/strict";
import { routeForHash, mayDismissEditor } from "../../src/shared/dialogs/dialog-navigation.ts";

test("browser navigation resolves new, old and empty hashes without opening unknown pages", () => {
  const pages = new Set(["overview", "schedule", "deadlines"]);
  for (const [hash, page] of [
    ["#schedule", "schedule"],
    ["#tasks", "deadlines"],
    ["#deadlines", "deadlines"],
    ["#missing", "overview"],
    ["", "overview"],
  ])
    assert.deepEqual(routeForHash(hash, pages), { page });
  assert.deepEqual(routeForHash("#owner-setup?invite=a%2Bb", pages), {
    page: "overview",
    invite: "a+b",
  });
});

test("closing an unchanged editor needs no confirmation, pending saves cannot be interrupted", () => {
  const unexpected = () => assert.fail("unexpected confirmation");
  assert.equal(mayDismissEditor(undefined, unexpected), true);
  assert.equal(mayDismissEditor("saving", unexpected), false);
  assert.equal(
    mayDismissEditor("dirty", () => false),
    false,
  );
  assert.equal(
    mayDismissEditor("dirty", () => true),
    true,
  );
});
