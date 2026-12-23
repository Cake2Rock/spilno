import type { RequestContext } from "../http/context";
import { HttpError, json } from "../http/response.ts";
import { db } from "../repositories/database.ts";
import { meta } from "../repositories/metadata.ts";
import { digest, equal, passwordHash, uid } from "../security/crypto.ts";
import { newSession, rateLimit, session } from "../security/session.ts";
export async function registerOwner(context: RequestContext) {
  const { request, env } = context;

  await rateLimit(request, env, "owner-setup");
  const b = (await request.json()) as any;
  const invitation = await meta(env, "ownerInvitation");
  let invite;
  try {
    invite = JSON.parse(invitation || "{}");
  } catch {
    throw new HttpError("Посилання недійсне", 403);
  }
  if (
    typeof b.invite !== "string" ||
    b.invite.length > 200 ||
    !invite.hash ||
    invite.expires < Date.now() ||
    !equal(await digest(b.invite), invite.hash)
  )
    throw new HttpError("Посилання недійсне або прострочене", 403);
  if (
    !/^[a-zA-Z0-9_.-]{3,40}$/.test(b.login || "") ||
    typeof b.password !== "string" ||
    b.password.length < 12 ||
    b.password.length > 256
  )
    throw new HttpError("Логін: 3–40 латинських символів. Пароль: 12–256 символів.");
  const salt = uid();
  const result = await db(env)
    .prepare(
      "INSERT INTO accounts(id,login,hash,salt) SELECT 'owner',?,?,? WHERE NOT EXISTS(SELECT 1 FROM accounts WHERE id='owner') AND EXISTS(SELECT 1 FROM meta WHERE key='ownerInvitation' AND value=?)",
    )
    .bind(b.login, await passwordHash(b.password, salt), salt, invitation)
    .run();
  if (!result.meta.changes)
    throw new HttpError("Профіль власника вже створено або посилання відкликано", 409);
  await db(env).prepare("DELETE FROM meta WHERE key='ownerInvitation'").run();
  return json({ ok: true }, 200, { "Set-Cookie": await newSession(request, env, "owner") });
}

export async function logout(context: RequestContext) {
  const { request, env } = context;

  const raw = request.headers.get("cookie")?.match(/(?:^|;\s*)spilno_session=([^;]+)/)?.[1];
  if (raw)
    await db(env)
      .prepare("DELETE FROM sessions WHERE token_hash=?")
      .bind(await digest(raw))
      .run();
  return json({ ok: true }, 200, {
    "Set-Cookie": "spilno_session=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/",
  });
}

export async function loginOrSetup(context: RequestContext) {
  const { request, env, path } = context;

  await rateLimit(request, env, path);
  const b = (await request.json()) as any;
  const account = await db(env)
    .prepare(
      path === "setup"
        ? "SELECT * FROM accounts WHERE id='admin'"
        : "SELECT * FROM accounts WHERE login=? AND id IN ('admin','owner')",
    )
    .bind(...(path === "setup" ? [] : [String(b.login || "")]))
    .first<any>();
  if (path === "setup") {
    if (account) throw new HttpError("Обліковий запис уже налаштовано", 409);
    if (!env.INITIAL_SETUP_KEY || !equal(String(b.setupKey || ""), env.INITIAL_SETUP_KEY))
      throw new HttpError("Неправильний код початкового налаштування", 403);
    if (
      !/^[a-zA-Z0-9_.-]{3,40}$/.test(b.login || "") ||
      typeof b.password !== "string" ||
      b.password.length < 12 ||
      b.password.length > 256
    )
      throw new HttpError("Логін: 3–40 латинських символів. Пароль: щонайменше 12 символів.");
    const salt = uid();
    await db(env)
      .prepare("INSERT INTO accounts(id,login,hash,salt) VALUES(?,?,?,?)")
      .bind("admin", b.login, await passwordHash(b.password, salt), salt)
      .run();
  } else {
    if (!account) throw new HttpError("Неправильний логін або пароль", 401);
    if (
      typeof b.password !== "string" ||
      b.password.length > 256 ||
      !equal(await passwordHash(b.password, account.salt), account.hash) ||
      b.login !== account.login
    )
      throw new HttpError("Неправильний логін або пароль", 401);
  }
  return json({ ok: true }, 200, {
    "Set-Cookie": await newSession(request, env, path === "setup" ? "admin" : account.id),
  });
}

export async function changePassword(context: RequestContext) {
  const { request, env } = context;

  const accountRole = (await session(request, env))!.role;
  const b = (await request.json()) as any,
    account = await db(env)
      .prepare("SELECT * FROM accounts WHERE id=?")
      .bind(accountRole)
      .first<any>();
  if (!equal(await passwordHash(String(b.current || ""), account.salt), account.hash))
    throw new HttpError("Поточний пароль неправильний", 401);
  if (typeof b.password !== "string" || b.password.length < 12 || b.password.length > 256)
    throw new HttpError("Пароль має містити 12–256 символів");
  const salt = uid();
  await db(env).batch([
    db(env)
      .prepare("UPDATE accounts SET salt=?,hash=? WHERE id=?")
      .bind(salt, await passwordHash(b.password, salt), accountRole),
    db(env).prepare("DELETE FROM sessions WHERE role=?").bind(accountRole),
  ]);
  return json({ ok: true }, 200, {
    "Set-Cookie": await newSession(request, env, accountRole),
  });
}
