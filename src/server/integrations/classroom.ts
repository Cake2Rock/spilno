import { HttpError, json } from "../http/response.ts";
import type { Env } from "../types.ts";
import { publicDeadlines } from "./classroom/deadlines.ts";
import { activeCourses } from "./classroom/google.ts";
import { configure, connect, callback, disconnect, connectedAccount } from "./classroom/oauth.ts";
import { connectionStatus, saveMappings, saveSchedule } from "./classroom/settings.ts";
import { lock, write } from "./classroom/store.ts";
import { sync } from "./classroom/sync.ts";
import type { ClassroomAdapter } from "./classroom/types.ts";

export { classroomDue, sourceTask } from "./classroom/deadlines.ts";
export { seal } from "./classroom/secrets.ts";

function isService(action: string, request: Request, env: Env) {
  return (
    (action === "sync" || action === "schedule") &&
    !!env.BACKUP_SERVICE_TOKEN &&
    request.headers.get("X-Spilno-Backup-Token") === env.BACKUP_SERVICE_TOKEN
  );
}

async function handleLocked(
  route: string,
  request: Request,
  url: URL,
  env: Env,
  adapter: ClassroomAdapter,
  service: boolean,
) {
  switch (route) {
    case "POST config":
      await configure(env, request, url);
      return json({ ok: true });
    case "POST connect":
      return connect(env, url);
    case "GET callback":
      return callback(env, request, url);
    case "POST disconnect":
      await disconnect(env);
      return json({ ok: true });
    case "GET courses": {
      const courses = await activeCourses(await connectedAccount(env));
      return json({
        courses: courses.map(({ id, name, section }) => ({ id, name, section: section || "" })),
      });
    }
    case "POST mappings":
      await saveMappings(env, request, adapter);
      return json({ ok: true });
    case "POST sync":
      return json(await sync(env, adapter, !service));
    default:
      throw new HttpError("Метод Classroom не підтримується", 405);
  }
}

export async function classroomRoute(
  request: Request,
  env: Env,
  adapter: ClassroomAdapter,
): Promise<Response> {
  const url = new URL(request.url);
  const action = url.pathname.slice("/api/classroom/".length);
  const route = request.method + " " + action;
  let release: (() => Promise<void>) | undefined;
  let authorized = false;
  try {
    if (route === "GET deadlines") {
      const { data } = await adapter.readSnapshot(env);
      return json({ deadlines: publicDeadlines(data.tasks) }, 200, {
        "Access-Control-Allow-Origin": "*",
      });
    }
    const service = isService(action, request, env);
    // The OAuth callback is authorized by one-use state bound to this browser.
    if (action === "callback") {
      if (
        !url.searchParams.get("state") ||
        !request.headers.get("cookie")?.includes("spilno_classroom_oauth=")
      )
        throw new HttpError("Недійсне підтвердження Google", 403);
    } else {
      if (!service) await adapter.admin(request, env);
      authorized = true;
    }
    if (route === "GET status") return json(await connectionStatus(env, url));
    if (route === "POST schedule" && service) return json(await saveSchedule(env, request));
    release = await lock(env);
    return await handleLocked(route, request, url, env, adapter, service);
  } catch (error) {
    const message =
      (error instanceof Error && error.message) || "Не вдалося виконати запит Classroom";
    if (action === "sync" && authorized) await write(env, "classroomError", message);
    const status =
      error && typeof error === "object" && "status" in error ? Number(error.status) : 400;
    return json({ error: message }, status || 400);
  } finally {
    await release?.();
  }
}
