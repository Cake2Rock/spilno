import { canManage } from "../../domain/access.ts";
import { HttpError } from "../http/response.ts";
import { db } from "../repositories/database.ts";
import type { Env } from "../types.ts";
import { digest, uid } from "./crypto.ts";

export async function session(request: Request, env: Env) {
  const raw = request.headers.get("cookie")?.match(/(?:^|;\s*)spilno_session=([^;]+)/)?.[1];
  if (!raw) return null;
  return db(env)
    .prepare("SELECT role,expires FROM sessions WHERE token_hash=? AND expires>?")
    .bind(await digest(raw), Date.now())
    .first<{ role: string; expires: number }>();
}

export async function newSession(request: Request, env: Env, role: string) {
  const token = uid() + uid();
  await db(env).prepare("DELETE FROM sessions WHERE expires<?").bind(Date.now()).run();
  await db(env)
    .prepare("INSERT INTO sessions(token_hash,role,expires) VALUES(?,?,?)")
    .bind(await digest(token), role, Date.now() + (canManage(role) ? 43200000 : 86400000))
    .run();
  return `spilno_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${canManage(role) ? 43200 : 86400}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
}

export async function admin(request: Request, env: Env) {
  if (!canManage((await session(request, env))?.role))
    throw new HttpError("Увійдіть як староста", 401);
}

export async function rateLimit(
  request: Request,
  env: Env,
  scope: string,
  max = 10,
  windowMs = 900000,
) {
  const key = await digest(scope + ":" + (request.headers.get("cf-connecting-ip") || "local"));
  await db(env)
    .prepare(
      "INSERT INTO attempts(key,count,reset) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN reset<? THEN 1 ELSE count+1 END,reset=CASE WHEN reset<? THEN excluded.reset ELSE reset END",
    )
    .bind(key, Date.now() + windowMs, Date.now(), Date.now())
    .run();
  const row = await db(env)
    .prepare("SELECT count FROM attempts WHERE key=?")
    .bind(key)
    .first<{ count: number }>();
  if ((row?.count || 0) > max)
    throw new HttpError("Забагато спроб. Спробуйте через 15 хвилин.", 429);
}
