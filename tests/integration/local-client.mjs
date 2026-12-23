import assert from "node:assert/strict";

if (!process.env.SPILNO_TEST_URL) throw new Error("Use npm run test:integration.");
const base = new URL(process.env.SPILNO_TEST_URL);
if (
  !["http:", "https:"].includes(base.protocol) ||
  !["127.0.0.1", "localhost"].includes(base.hostname) ||
  base.port === "8897" ||
  base.href !== base.origin + "/"
) {
  throw new Error("Integration tests may only modify the isolated local copy.");
}

// Do not forward credentials, uploaded files or writes through redirects.
function localFetch(path, options) {
  return fetch(base.origin + path, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
}

export async function page(path) {
  const response = await localFetch(path);
  assert.equal(response.status, 200, path);
  return response.text();
}

function client(cookie) {
  return async (path, { body, status = 200, headers = {} } = {}) => {
    const asJson = body !== undefined && !(body instanceof FormData);
    const response = await localFetch("/api/" + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(cookie && { Cookie: cookie }),
        ...(asJson && { "Content-Type": "application/json" }),
        ...headers,
      },
      body: asJson ? JSON.stringify(body) : body,
    });
    const json = response.headers.get("content-type")?.includes("application/json")
      ? await response.json()
      : undefined;
    assert(
      [status].flat().includes(response.status),
      `${path}: expected ${status}, got ${response.status} ${json?.error || ""}`,
    );
    return { json, response };
  };
}

export const guest = client();

export function signedIn({ response }) {
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie, /^spilno_session=[^;]+;.*HttpOnly/);
  return client(cookie.split(";")[0]);
}
