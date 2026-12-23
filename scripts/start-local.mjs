import { prepareConfig } from "./local-runtime.mjs";
import { constants, copyFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { startLectures } from "./lectures.mjs";

const { file } = prepareConfig(".");
if (!existsSync(".dev.vars")) {
  copyFileSync(".dev.vars.example", ".dev.vars", constants.COPYFILE_EXCL);
  console.info(
    "Created .dev.vars for the local demo. Use INITIAL_SETUP_KEY for the first profile.",
  );
}
const cli = new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url);
const child = spawn(
  process.execPath,
  [
    fileURLToPath(cli),
    "dev",
    "--config",
    file,
    "--local",
    "--persist-to",
    ".wrangler/state",
    "--ip",
    "127.0.0.1",
    "--port",
    "8897",
    "--inspector-port",
    "0",
  ],
  { stdio: "inherit" },
);
const lectures = startLectures();
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    lectures?.kill();
    child.kill(signal);
  });
child.on("error", (error) => {
  lectures?.kill();
  console.error(error.message);
  process.exitCode = 1;
});
child.on("exit", (code) => {
  lectures?.kill();
  process.exitCode = code ?? 1;
});
