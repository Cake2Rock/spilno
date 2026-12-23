import { HttpError } from "../../http/response.ts";
import { encoder } from "../../security/crypto.ts";
import type { Env } from "../../types.ts";
import type { ClientConfig, Account, PendingAuthorization } from "./types.ts";
import { read, write } from "./store.ts";

type Ciphertext = { iv: string; data: string };
type Secrets = {
  classroomConfig: ClientConfig;
  classroomAccount: Account;
  classroomPending: PendingAuthorization;
};

const b64 = (v: Uint8Array) => btoa(String.fromCharCode(...v));
const unb64 = (v: string) => Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
const url64 = (v: Uint8Array) => b64(v).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function hash(s: string) {
  return url64(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(s))));
}
async function encryptionKey(env: Env) {
  if (!env.CLASSROOM_ENCRYPTION_KEY)
    throw new HttpError("Шифрування Classroom ще не налаштовано на сервері", 503);
  return crypto.subtle.importKey(
    "raw",
    await crypto.subtle.digest("SHA-256", encoder.encode(env.CLASSROOM_ENCRYPTION_KEY)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(env: Env, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await encryptionKey(env),
    encoder.encode(JSON.stringify(value)),
  );
  return { iv: b64(iv), data: b64(new Uint8Array(ciphertext)) };
}
export function randomToken() {
  return url64(crypto.getRandomValues(new Uint8Array(32)));
}
export async function saveSecret<K extends keyof Secrets>(env: Env, key: K, value: Secrets[K]) {
  await write(env, key, await seal(env, value));
}
export async function secret<K extends keyof Secrets>(
  env: Env,
  key: K,
): Promise<Secrets[K] | null> {
  const value = await read<Ciphertext>(env, key);
  return value ? decrypt(env, value) : null;
}
export async function decrypt<T>(env: Env, value: Ciphertext): Promise<T> {
  try {
    const decoded = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: unb64(value.iv) },
      await encryptionKey(env),
      unb64(value.data),
    );
    return JSON.parse(new TextDecoder().decode(decoded));
  } catch {
    throw new HttpError(
      "Не вдалося розшифрувати підключення Classroom. Налаштуйте його повторно.",
      503,
    );
  }
}
