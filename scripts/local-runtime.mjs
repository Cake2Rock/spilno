import "./environment.mjs";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const output = path.resolve("dist/server");
const builtConfig = path.join(output, "wrangler.json");

// Wrangler resolves local secrets relative to its config, away from the built bundle.
export function prepareConfig(folder) {
  if (!existsSync(builtConfig)) throw new Error("Run npm run build first.");
  const config = JSON.parse(readFileSync(builtConfig, "utf8"));
  config.main = path.resolve(output, config.main);
  config.base_dir = output;
  config.assets.directory = path.resolve(output, config.assets.directory);
  const file = path.join(folder, ".spilno-preview.json");
  writeFileSync(file, JSON.stringify(config));
  return { file, main: config.main };
}

export function initDatabase(folder, config = builtConfig) {
  mkdirSync(folder, { recursive: true });
  const sql = readFileSync("drizzle/0000_slim_fantastic_four.sql", "utf8")
    .replace(/CREATE TABLE /g, "CREATE TABLE IF NOT EXISTS ")
    .replace(/CREATE UNIQUE INDEX /g, "CREATE UNIQUE INDEX IF NOT EXISTS ")
    .replace(/CREATE INDEX /g, "CREATE INDEX IF NOT EXISTS ");
  const file = path.join(folder, "init.sql");
  writeFileSync(file, sql);
  const state = path.join(folder, "state");
  const run = spawnSync(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "d1",
      "execute",
      "DB",
      "--local",
      "--config",
      config,
      "--persist-to",
      state,
      "--file",
      file,
    ],
    { stdio: "inherit" },
  );
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error("Local database initialization failed");
  return state;
}
