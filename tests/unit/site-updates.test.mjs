import { test } from "node:test";
import assert from "node:assert/strict";
import { createSiteUpdater } from "../../src/domain/site-updates.ts";

function fixture() {
  const reloaded = [],
    notices = [];
  let version = "build-a",
    safe = true,
    offline = false;
  const updater = createSiteUpdater({
    currentVersion: "build-a",
    fetchVersion: async () => {
      if (offline) throw new Error("offline");
      return version;
    },
    isSafe: () => safe,
    reload: (v) => reloaded.push(v),
    onPending: (v) => notices.push(v),
  });
  return {
    updater,
    reloaded,
    notices,
    setVersion: (v) => {
      version = v;
    },
    setSafe: (v) => {
      safe = v;
    },
    setOffline: (v) => {
      offline = v;
    },
  };
}
test("a new deployment reloads once; the current deployment and failed requests do not reload", async () => {
  const f = fixture();
  await f.updater.check();
  assert.deepEqual(f.reloaded, []);
  f.setVersion("build-b");
  f.setOffline(true);
  await f.updater.check();
  assert.deepEqual(f.reloaded, []);
  f.setOffline(false);
  await f.updater.check();
  await f.updater.check();
  assert.deepEqual(f.reloaded, ["build-b"]);
});
test("an update waits while editing or saving and is applied only after the guard permits it", async () => {
  const f = fixture();
  f.setVersion("build-b");
  f.setSafe(false);
  await f.updater.check();
  await f.updater.check();
  assert.deepEqual(f.reloaded, []);
  assert.equal(f.notices.at(-1), true);
  f.setSafe(true);
  await f.updater.check();
  assert.deepEqual(f.reloaded, ["build-b"]);
});
test("a deployment rolled back during editing cancels its pending update", async () => {
  const f = fixture();
  f.setSafe(false);
  f.setVersion("build-b");
  await f.updater.check();
  f.setVersion("build-a");
  await f.updater.check();
  f.setSafe(true);
  await f.updater.check();
  assert.deepEqual(f.reloaded, []);
  assert.equal(f.notices.at(-1), false);
});
test("overlapping checks share one request and re-check the editing guard after the response arrives", async () => {
  let resolve,
    requests = 0,
    safe = true;
  const reloaded = [];
  const updater = createSiteUpdater({
    currentVersion: "build-a",
    fetchVersion: () => {
      requests++;
      return new Promise((r) => {
        resolve = r;
      });
    },
    isSafe: () => safe,
    reload: (v) => reloaded.push(v),
    onPending: () => {},
  });
  const first = updater.check();
  await updater.check();
  assert.equal(requests, 1);
  safe = false;
  resolve("build-b");
  await first;
  assert.deepEqual(reloaded, []);
});
test("invalid responses and development builds never trigger navigation", async () => {
  const f = fixture();
  for (const value of ["", "development", "<html>error</html>", "x".repeat(100)]) {
    f.setVersion(value);
    await f.updater.check();
  }
  assert.deepEqual(f.reloaded, []);
});
