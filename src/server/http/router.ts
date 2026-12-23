import { classroomRoute } from "../integrations/classroom";
import { ensureSeed, mutate, readSnapshot } from "../repositories/records";
import { admin } from "../security/session";
import type { Env } from "../types";
import { checkRequestOrigin, finishRequestBody } from "./request";
import { HttpError, json } from "./response.ts";
import { routes } from "./routes";
export async function handleApi(request: Request, env: Env) {
  try {
    const url = new URL(request.url),
      path = url.pathname.replace(/^\/api\/?/, "");
    if (!["GET", "HEAD"].includes(request.method)) {
      checkRequestOrigin(request, url);
      if (Number(request.headers.get("content-length") || 0) > 12 * 1024 * 1024)
        throw new HttpError("Файл завеликий (максимум 12 МБ)", 413);
    }
    await ensureSeed(env);
    if (path.startsWith("classroom/"))
      return await classroomRoute(request, env, { admin, readSnapshot, mutate });
    const context = { request, env, url, path };
    for (const route of routes) {
      if (!route.matches(context)) continue;
      if (route.access === "manager") await admin(request, env);
      const response = await route.handle(context);
      if (response) return response;
    }
    await admin(request, env);
    throw new HttpError("Сторінку не знайдено", 404);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 400;
    console.error("Spilno API", e instanceof Error ? e.message : "error");
    return json({ error: e instanceof Error ? e.message : "Не вдалося виконати дію" }, status);
  } finally {
    await finishRequestBody(request);
  }
}
