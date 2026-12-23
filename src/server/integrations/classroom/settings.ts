import { HttpError } from "../../http/response.ts";
import type { Env } from "../../types.ts";
import { activeCourses } from "./google.ts";
import { callbackUri, connectedAccount } from "./oauth.ts";
import { secret } from "./secrets.ts";
import { read, settings, write } from "./store.ts";
import type { ClassroomAdapter, CourseMapping } from "./types.ts";

export async function connectionStatus(env: Env, url: URL) {
  const config = await secret(env, "classroomConfig");
  const account = await secret(env, "classroomAccount");
  return {
    encryptionReady: !!env.CLASSROOM_ENCRYPTION_KEY,
    configured: !!config,
    clientId: config?.clientId || "",
    redirectUri: config?.redirectUri || callbackUri(url),
    connected: !!account,
    email: account?.email || "",
    ...(await settings(env)),
    lastSync: await read(env, "classroomLastSync"),
    error: await read(env, "classroomError"),
    schedule: await read(env, "classroomSchedule"),
  };
}

export async function saveSchedule(env: Env, request: Request) {
  const { automationId } = (await request.json()) as { automationId?: unknown };
  if (typeof automationId !== "string" || automationId.length > 200)
    throw new HttpError("Некоректний розклад");
  const schedule = { automationId, intervalMinutes: 60 };
  await write(env, "classroomSchedule", schedule);
  return { ok: true, schedule };
}

export async function saveMappings(env: Env, request: Request, adapter: ClassroomAdapter) {
  const body = (await request.json()) as { enabled?: unknown; mappings?: unknown };
  if (!Array.isArray(body.mappings) || body.mappings.length > 40)
    throw new HttpError("Можна прив’язати до 40 курсів");
  const courses = await activeCourses(await connectedAccount(env));
  const { data } = await adapter.readSnapshot(env);
  const seen = new Set<string>();
  const mappings = body.mappings.map((mapping: Partial<CourseMapping>) => {
    const course = courses.find((c) => c.id === mapping.courseId);
    const subject = data.subjects.find((s) => s.id === mapping.subjectId);
    if (!course || seen.has(course.id) || !subject)
      throw new HttpError("Оберіть доступний курс і предмет сайту");
    seen.add(course.id);
    return { courseId: course.id, name: String(course.name).slice(0, 250), subjectId: subject.id };
  });
  await write(env, "classroomSettings", { enabled: body.enabled === true, mappings });
}
