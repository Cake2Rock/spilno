import { attendanceId } from "../../domain/attendance.ts";
import {
  type Data,
  eligible,
  kinds,
  validateDeadlineLink,
  validateEntity,
} from "../../domain/index.ts";
import { validateOcrRules } from "../../features/recognition/domain/matching.ts";
import type { RecordChange } from "../commands/types.ts";
import type { RequestContext } from "../http/context";
import { HttpError, json, revisionConflict } from "../http/response.ts";
import { db } from "../repositories/database.ts";
import { meta } from "../repositories/metadata.ts";
import { mutate, readSnapshot } from "../repositories/records.ts";
import { snapshot } from "../services/backups.ts";
export async function listBackups(context: RequestContext) {
  const { env } = context;

  const rows = await db(env)
    .prepare(
      "SELECT id,created_at AS createdAt,kind,size,mirror_status AS mirrorStatus FROM backups ORDER BY created_at DESC LIMIT 100",
    )
    .all();
  const excel = env.BUCKET ? await env.BUCKET.list({ prefix: "excel/", limit: 100 }) : null;
  return json({
    backups: rows.results,
    excel:
      excel?.objects.map((o) => ({
        key: o.key,
        size: o.size,
        uploaded: o.uploaded,
      })) || [],
    mirrorConfigured: !!env.BACKUP_MIRROR_URL,
    schedule: (await meta(env, "backupSchedule")) || null,
    drive: JSON.parse((await meta(env, "driveBackupConfig")) || "null"),
    lastDriveArchive: JSON.parse((await meta(env, "lastDriveArchive")) || "null"),
  });
}

export async function createBackup({ env }: RequestContext) {
  return json(await snapshot(env, "manual"));
}

export async function downloadBackup(context: RequestContext) {
  const { env, path } = context;

  const b = await db(env)
    .prepare("SELECT object_key FROM backups WHERE id=?")
    .bind(path.slice(7))
    .first<{ object_key: string }>();
  if (!b) throw new HttpError("Копію не знайдено", 404);
  const o = await env.BUCKET?.get(b.object_key);
  if (!o) throw new HttpError("Файл не знайдено", 404);
  return new Response(await o.arrayBuffer(), {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Length": String(o.size),
      "Content-Disposition": 'attachment; filename="spilno-backup.json.gz"',
      "Cache-Control": "no-store",
    },
  });
}

async function decodeBackup(request: Request) {
  let bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > 12 * 1024 * 1024) throw new HttpError("Файл завеликий", 413);
  if (bytes[0] === 31 && bytes[1] === 139) {
    const reader = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"))
      .getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 20 * 1024 * 1024) {
        await reader.cancel();
        throw new HttpError("Розпакована копія завелика", 413);
      }
      chunks.push(value);
    }
    bytes = new Uint8Array(length);
    let p = 0;
    for (const c of chunks) {
      bytes.set(c, p);
      p += c.length;
    }
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

function validateBackup(b: { format?: string; version?: number; data?: Data }) {
  if (b?.format !== "spilno-backup" || b.version !== 1 || !b.data?.settings)
    throw new HttpError("Це не резервна копія Спільно");
  const restored = b.data;
  const settings = restored.settings;
  if (
    typeof settings !== "object" ||
    Array.isArray(settings) ||
    ["group", "faculty"].some(
      (key) => settings[key] !== undefined && typeof settings[key] !== "string",
    )
  )
    throw new HttpError("Пошкоджені налаштування групи");

  // Check every table before resolving references into other tables.
  let count = 0;
  for (const kind of kinds) {
    const rows = restored[kind];
    if (!Array.isArray(rows)) throw new HttpError("Пошкоджений розділ: " + kind);
    count += rows.length;
    if (count > 20000) throw new HttpError("Завелика резервна копія");
    const ids = new Set<string>();
    for (const row of rows) {
      if (typeof row?.id !== "string" || !row.id.trim() || ids.has(row.id))
        throw new HttpError("Пошкоджені ідентифікатори");
      ids.add(row.id);
    }
  }
  if (restored.settings.ocrRules !== undefined)
    restored.settings.ocrRules = validateOcrRules(restored.settings.ocrRules, restored.students);
  const lessons = new Map(restored.lessons.map((lesson) => [lesson.id, lesson]));
  const students = new Map(restored.students.map((student) => [student.id, student]));
  for (const k of kinds) {
    for (const v of restored[k]) {
      if (k !== "attendance") validateEntity(k, v, restored);
      else {
        const l = lessons.get(v.lessonId),
          s = students.get(v.studentId);
        if (
          !l ||
          !s ||
          !eligible(s, l) ||
          v.id !== attendanceId(v.lessonId, v.studentId) ||
          (v.status !== undefined && !["present", "absent"].includes(v.status))
        )
          throw new HttpError("Пошкоджена відвідуваність");
      }
    }
  }
  if (restored.settings.deadlineLinks !== undefined) {
    if (
      !Array.isArray(restored.settings.deadlineLinks) ||
      restored.settings.deadlineLinks.length > 40
    )
      throw new HttpError("Пошкоджені посилання дедлайнів");
    const ids = new Set<string>();
    restored.settings.deadlineLinks = restored.settings.deadlineLinks.map((link: any) => {
      if (typeof link?.id !== "string" || !link.id || link.id.length > 100 || ids.has(link.id))
        throw new HttpError("Пошкоджені ідентифікатори посилань");
      ids.add(link.id);
      return { id: link.id, ...validateDeadlineLink(link) };
    });
  }
  return { restored, count };
}

export async function restoreBackup({ request, env }: RequestContext) {
  const revision = Number(request.headers.get("x-revision"));
  if (!Number.isSafeInteger(revision) || revision < 1) throw new HttpError("Потрібна версія даних");
  const backup = await decodeBackup(request).catch((error) => {
    if (error instanceof HttpError) throw error;
    throw new HttpError("Не вдалося прочитати резервну копію");
  });
  const { restored, count } = validateBackup(backup);
  const { data: current, revision: latest } = await readSnapshot(env);
  if (latest !== revision) throw revisionConflict();
  await snapshot(env, "safety");
  const changes: RecordChange[] = [
    ...kinds.flatMap((k) => current[k].map((v) => ({ kind: k, id: v.id, remove: true }))),
    ...kinds.flatMap((k) => restored[k].map((v) => ({ kind: k, value: v }))),
  ];
  await mutate(env, revision, changes, restored.settings);
  return json({ ok: true, count });
}
