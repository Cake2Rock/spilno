import { HttpError } from "./response.ts";

export function checkRequestOrigin(request: Request, url = new URL(request.url)) {
  const origin = request.headers.get("Origin");
  if ((origin && origin !== url.origin) || request.headers.get("Sec-Fetch-Site") === "cross-site")
    throw new HttpError("Запит з іншого сайту заборонено", 403);
}

export async function finishRequestBody(request: Request) {
  if (
    ["GET", "HEAD"].includes(request.method) ||
    !request.body ||
    request.bodyUsed ||
    request.body.locked
  )
    return;
  const reader = request.body.getReader();
  let bytes = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > 16384) {
        await reader.cancel();
        break;
      }
    }
  } catch {
    /* A disconnected peer has nothing left to consume. */
  } finally {
    reader.releaseLock();
  }
}
