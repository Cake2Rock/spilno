import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const files = readdirSync("tests/unit")
  .filter((name) => name.endsWith(".test.mjs"))
  .sort()
  .map((name) => "tests/unit/" + name);
if (!files.length) throw new Error("No unit tests found in tests/unit");

// Node 22.15+ loads these TypeScript modules directly and isolates each test file.
const run = spawnSync(process.execPath, ["--test", ...process.argv.slice(2), ...files], {
  stdio: "inherit",
});
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
