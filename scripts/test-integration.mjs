import "./environment.mjs";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { unstable_dev } from "wrangler";
import { initDatabase, prepareConfig } from "./local-runtime.mjs";

mkdirSync(".wrangler", { recursive: true });
const root = realpathSync(".wrangler");
const folder = mkdtempSync(path.join(root, "test-"));
try {
  copyFileSync(".dev.vars.example", path.join(folder, ".dev.vars"));
  const { file, main } = prepareConfig(folder);
  const persistTo = initDatabase(folder, file);
  const worker = await unstable_dev(main, {
    config: file,
    persistTo,
    local: true,
    bundle: false,
    ip: "127.0.0.1",
    port: 0,
    logLevel: "none",
    experimental: { disableDevRegistry: true, watch: false, disableExperimentalWarning: true },
  });
  try {
    process.env.SPILNO_TEST_URL = `http://127.0.0.1:${worker.port}`;
    await import("../tests/integration/http.mjs");
  } finally {
    await worker.stop();
  }
} finally {
  if (realpathSync(folder) !== folder || path.dirname(folder) !== root)
    throw new Error("Unexpected test directory");
  await rm(folder, { recursive: true, maxRetries: 5 });
}
