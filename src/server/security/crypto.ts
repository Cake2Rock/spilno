export const encoder = new TextEncoder();

export const uid = () => crypto.randomUUID();

export async function digest(s: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(s))), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}

export async function passwordHash(password: string, salt: string) {
  const k = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  return Array.from(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt: encoder.encode(salt),
          iterations: 100000,
          hash: "SHA-256",
        },
        k,
        256,
      ),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}

export function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let n = 0;
  for (let i = 0; i < a.length; i++) n |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return n === 0;
}
