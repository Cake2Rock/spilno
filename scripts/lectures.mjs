import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const windows = process.platform === "win32";
const venv = ".lecture/venv";
const python =
  process.env.SPILNO_PYTHON || venv + (windows ? "/Scripts/python.exe" : "/bin/python");

function run(exe, args) {
  const result = spawnSync(exe, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function setup() {
  if (!existsSync(python)) {
    run(process.env.PYTHON || (windows ? "python" : "python3"), ["-m", "venv", venv]);
  }
  run(python, ["-m", "pip", "install", "-r", "lecture_tools/requirements.txt"]);
  run(python, ["-m", "lecture_tools.models"]);
}

export function startLectures() {
  if (!existsSync(python)) {
    console.info("For offline transcription, run npm run lectures:setup and restart.");
    return;
  }
  const service = spawn(python, ["-m", "lecture_tools.server"], { stdio: "inherit" });
  service.on("error", (error) => console.error(error.message));
  return service;
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , action, ...args] = process.argv;
  if (action === "setup") setup();
  if (action === "test") run(python, ["-m", "unittest", "discover", "-s", "lecture_tools/tests"]);
  if (action === "cli") run(python, ["-m", "lecture_tools", ...args]);
}
