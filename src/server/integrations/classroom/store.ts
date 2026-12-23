import { HttpError } from "../../http/response.ts";
import { db } from "../../repositories/database.ts";
import { meta, setMeta } from "../../repositories/metadata.ts";
import type { Env } from "../../types.ts";
import type { Settings } from "./types.ts";

export async function read<T>(env: Env, key: string): Promise<T | null> {
  const raw = await meta(env, key);
  return raw ? JSON.parse(raw) : null;
}
export const write = (env: Env, key: string, value: unknown) =>
  setMeta(env, key, JSON.stringify(value));
export async function erase(env: Env, key: string) {
  await db(env).prepare("DELETE FROM meta WHERE key=?").bind(key).run();
}
const emptySettings: Settings = { enabled: false, mappings: [] };
export const clearMappings = (env: Env) => write(env, "classroomSettings", emptySettings);
export async function settings(env: Env) {
  return (await read<Settings>(env, "classroomSettings")) ?? emptySettings;
}
export async function resetConnection(env: Env) {
  await erase(env, "classroomAccount");
  await erase(env, "classroomPending");
  await clearMappings(env);
}
export async function ignoredTasks(env: Env) {
  const { results } = await db(env)
    .prepare("SELECT key FROM meta WHERE key LIKE 'classroomIgnore:%'")
    .all<{ key: string }>();
  return new Set(results.map((row) => row.key.slice("classroomIgnore:".length)));
}

export async function consumePending(env: Env, raw: string) {
  const used = await db(env)
    .prepare("DELETE FROM meta WHERE key='classroomPending' AND value=?")
    .bind(raw)
    .run();
  if (!used.meta.changes) throw new HttpError("Це підтвердження вже використано", 403);
}

export async function lock(env: Env) {
  const token = crypto.randomUUID();
  const result = await db(env)
    .prepare(
      "INSERT INTO meta(key,value) VALUES('classroomLock',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE CAST(json_extract(meta.value,'$.expires') AS INTEGER)<?",
    )
    .bind(JSON.stringify({ token, expires: Date.now() + 600000 }), Date.now())
    .run();
  if (!result.meta.changes)
    throw new HttpError("Classroom уже синхронізується. Спробуйте трохи пізніше.", 409);
  return async () => {
    await db(env)
      .prepare("DELETE FROM meta WHERE key='classroomLock' AND json_extract(value,'$.token')=?")
      .bind(token)
      .run();
  };
}
