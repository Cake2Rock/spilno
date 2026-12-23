import type { Env } from "../types.ts";
import { db } from "./database.ts";

export async function meta(env: Env, key: string) {
  return (
    await db(env)
      .prepare("SELECT value FROM meta WHERE key = ?")
      .bind(key)
      .first<{ value: string }>()
  )?.value;
}

export async function setMeta(env: Env, key: string, value: string) {
  await db(env)
    .prepare(
      "INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    )
    .bind(key, value)
    .run();
}
