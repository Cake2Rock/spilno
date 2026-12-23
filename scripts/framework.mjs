import "./environment.mjs";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { existsSync, realpathSync } from "node:fs";
import { copyFile, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
const [command, ...args] = process.argv.slice(2);
if (!["build", "dev"].includes(command)) throw new Error("Expected build or dev");
// Keep the relative URLs in Fontsource's stylesheet intact across CSS bundlers.
const fonts = "node_modules/@fontsource-variable/inter";
await mkdir("public/fonts/files", { recursive: true });
await copyFile(fonts + "/index.css", "public/fonts/inter.css");
await copyFile(fonts + "/LICENSE", "public/fonts/LICENSE");
for (const file of await readdir(fonts + "/files")) {
  if (file.endsWith("-wght-normal.woff2"))
    await copyFile(fonts + "/files/" + file, "public/fonts/files/" + file);
}
if (command === "build") {
  const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
  const output = path.join(root, "dist");
  if (existsSync(output)) {
    if (path.relative(root, realpathSync(output)) !== "dist")
      throw new Error("Unexpected build output path");
    await rm(output, { recursive: true, maxRetries: 5 });
    if (existsSync(output)) throw new Error("Previous build output was not cleared");
  }
}
process.env.VITE_SPILNO_BUILD_ID ??= command === "build" ? randomUUID() : "development";
const cli = new URL("../node_modules/vinext/dist/cli.js", import.meta.url);
process.argv = [
  process.execPath,
  fileURLToPath(cli),
  command,
  ...(command === "dev" ? ["--port", "5180"] : []),
  ...args,
];
await import(cli.href);
