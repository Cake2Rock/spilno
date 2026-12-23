import { HttpError, json } from "../../http/response.ts";
import { meta } from "../../repositories/metadata.ts";
import type { Env } from "../../types.ts";
import { requestToken, profile, verifyAccess, revokeToken } from "./google.ts";
import { hash, randomToken, saveSecret, secret, decrypt } from "./secrets.ts";
import { clearMappings, consumePending, erase, resetConnection, write } from "./store.ts";
import type { Account, ClientConfig, PendingAuthorization } from "./types.ts";

const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
];
const callbackPath = "/api/classroom/callback";
const lifetimeSeconds = 600;
const cookie = (value: string, secure: boolean, age: number) =>
  `spilno_classroom_oauth=${value}; HttpOnly; SameSite=Lax; Path=${callbackPath}; Max-Age=${age}${secure ? "; Secure" : ""}`;
const expiresAt = (seconds?: number) => Date.now() + Number(seconds || 3600) * 1000;
export function callbackUri(url: URL) {
  return url.origin + callbackPath;
}

export async function configure(env: Env, request: Request, url: URL) {
  const body = await request.json<{ clientId?: unknown; clientSecret?: unknown }>();
  const old = await secret(env, "classroomConfig");
  if (
    typeof body.clientId !== "string" ||
    !/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(body.clientId)
  )
    throw new HttpError("Укажіть Google OAuth Client ID для вебзастосунку");
  const clientSecret =
    body.clientSecret || (old?.clientId === body.clientId ? old?.clientSecret : "");
  if (typeof clientSecret !== "string" || clientSecret.length < 8 || clientSecret.length > 512)
    throw new HttpError("Укажіть Client Secret із Google Cloud");
  await saveSecret(env, "classroomConfig", {
    clientId: body.clientId,
    clientSecret,
    redirectUri: callbackUri(url),
  });
  await resetConnection(env);
  await erase(env, "classroomError");
}

export async function connect(env: Env, url: URL) {
  const config = await secret(env, "classroomConfig");
  if (!config) throw new HttpError("Спочатку збережіть OAuth-налаштування");
  if (new URL(config.redirectUri).origin !== url.origin)
    throw new HttpError("Відкрийте Classroom на " + new URL(config.redirectUri).origin);
  const state = randomToken();
  const verifier = randomToken();
  await saveSecret(env, "classroomPending", {
    hash: await hash(state),
    verifier,
    createdAt: Date.now(),
    clientId: config.clientId,
  });
  const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  for (const [key, value] of Object.entries({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge: await hash(verifier),
    code_challenge_method: "S256",
  }))
    target.searchParams.set(key, value);
  return json({ url: target.href }, 200, {
    "Set-Cookie": cookie(state, url.protocol === "https:", lifetimeSeconds),
  });
}

async function authorizeCallback(env: Env, request: Request, url: URL) {
  const state = url.searchParams.get("state") || "",
    browserState = request.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)spilno_classroom_oauth=([^;]+)/)?.[1];
  const raw = await meta(env, "classroomPending");
  const pending = raw ? await decrypt<PendingAuthorization>(env, JSON.parse(raw)) : null;
  const config = await secret(env, "classroomConfig");
  if (
    !state ||
    state !== browserState ||
    !raw ||
    !pending ||
    !config ||
    Date.now() - pending.createdAt > lifetimeSeconds * 1000 ||
    pending.hash !== (await hash(state)) ||
    config.clientId !== pending.clientId ||
    new URL(config.redirectUri).origin !== url.origin
  )
    throw new HttpError(
      "Недійсне або прострочене підтвердження Google. Почніть підключення знову.",
      403,
    );
  await consumePending(env, raw);
  return { config, verifier: pending.verifier };
}

async function exchangeCode(
  config: ClientConfig,
  verifier: string,
  code: string,
): Promise<Account> {
  const result = await requestToken(config, {
    redirect_uri: config.redirectUri,
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
  });
  if (!result.refresh_token)
    throw new HttpError(
      "Google не надав фоновий доступ. Повторіть підключення й підтвердьте дозволи.",
    );
  const identity = await profile(result.access_token);
  if (!identity.sub) throw new HttpError("Не вдалося підтвердити обліковий запис Google");
  const account = {
    accessToken: result.access_token,
    refreshToken: result.refresh_token,
    expiresAt: expiresAt(result.expires_in),
    email: identity.email || "Google",
    accountKey: await hash(identity.sub),
  };
  await verifyAccess(account);
  return account;
}

export async function callback(env: Env, request: Request, url: URL) {
  const { config, verifier } = await authorizeCallback(env, request, url);
  const back = () =>
    new Response(null, {
      status: 302,
      headers: {
        Location: url.origin + "/#classroom",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "Set-Cookie": cookie("", url.protocol === "https:", 0),
      },
    });
  if (url.searchParams.has("error")) {
    await write(env, "classroomError", "Дозвіл Google не надано. Спробуйте підключитися знову.");
    return back();
  }
  const code = url.searchParams.get("code");
  if (!code) throw new HttpError("Google не повернув код підтвердження");
  try {
    const account = await exchangeCode(config, verifier, code);
    const old = await secret(env, "classroomAccount");
    if (old && old.accountKey !== account.accountKey) await clearMappings(env);
    await saveSecret(env, "classroomAccount", account);
    await erase(env, "classroomError");
  } catch (error) {
    await write(
      env,
      "classroomError",
      error instanceof Error ? error.message : "Не вдалося підключити Classroom",
    );
  }
  return back();
}

export async function disconnect(env: Env) {
  const account = await secret(env, "classroomAccount");
  if (account) await revokeToken(account);
  await resetConnection(env);
}

export async function connectedAccount(env: Env) {
  const config = await secret(env, "classroomConfig");
  const account = await secret(env, "classroomAccount");
  if (!config || !account) throw new HttpError("Спочатку підключіть Google Classroom", 409);
  if (account.expiresAt > Date.now() + 60000) return account;
  const result = await requestToken(config, {
    refresh_token: account.refreshToken,
    grant_type: "refresh_token",
  });
  const next = {
    ...account,
    accessToken: result.access_token,
    refreshToken: result.refresh_token || account.refreshToken,
    expiresAt: expiresAt(result.expires_in),
  };
  await saveSecret(env, "classroomAccount", next);
  return next;
}
