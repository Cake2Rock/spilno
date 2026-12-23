import { deadlineFileCount, deadlineFileLimit, validateEntity } from "../../domain/index.ts";
import type { RequestContext } from "../http/context";
import { HttpError, json } from "../http/response.ts";
import { mutate, readData, readSnapshot } from "../repositories/records.ts";
import { uid } from "../security/crypto.ts";
import { sha256 } from "../services/drive-archive.ts";
import { attendanceXlsx } from "../services/journal-export.ts";
export async function downloadDeadlineFile(context: RequestContext) {
  const { env, url } = context;

  const { data } = await readSnapshot(env, "visitor");
  const task = data.tasks.find((t) => t.id === url.searchParams.get("task"));
  const file = task?.attachments?.find((f: any) => f.id === url.searchParams.get("file"));
  if (!file) throw new HttpError("Файл не знайдено", 404);
  const object = await env.BUCKET?.get("deadline-files/" + file.id);
  if (!object) throw new HttpError("Файл не знайдено у сховищі", 404);
  return new Response(object.body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`,
      "Content-Length": String(object.size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

export async function saveDeadlineWithFiles(context: RequestContext) {
  const { request, env } = context;

  if (!env.BUCKET) throw new HttpError("Сховище файлів недоступне", 503);
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError("Порожній запит");
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 12 * 1024 * 1024) {
      await reader.cancel();
      throw new HttpError("Завантаження завелике", 413);
    }
    chunks.push(value);
  }
  const form = await new Response(new Blob(chunks as BlobPart[]), {
    headers: { "Content-Type": request.headers.get("content-type") || "" },
  }).formData();
  const { data, revision } = await readSnapshot(env);
  if (Number(form.get("revision")) !== revision)
    throw new HttpError("Дані вже змінилися. Оновіть сторінку й повторіть дію.", 409);
  const input = JSON.parse(String(form.get("value") || "{}"));
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new HttpError("Некоректний дедлайн");
  const previous = input.id ? data.tasks.find((t) => t.id === input.id) : null;
  if (input.id && !previous) throw new HttpError("Дедлайн не знайдено", 404);
  const removed = JSON.parse(String(form.get("removeFiles") || "[]"));
  if (
    !Array.isArray(removed) ||
    removed.some((id) => !previous?.attachments?.some((f: any) => f.id === id))
  )
    throw new HttpError("Файл не належить цьому дедлайну");
  const attachments = (previous?.attachments || []).filter((f: any) => !removed.includes(f.id));
  const uploads = form.getAll("files");
  if (attachments.length + uploads.length > deadlineFileCount)
    throw new HttpError("До дедлайну можна прикріпити до 10 файлів");
  if (
    uploads.some((f) => typeof f === "string") ||
    uploads.reduce((n, f) => n + (typeof f === "string" ? 0 : f.size), 0) > deadlineFileLimit
  )
    throw new HttpError("За один раз можна завантажити до 10 МБ файлів", 413);
  const task = { ...input, id: previous?.id || uid(), attachments };
  delete task.lesson;
  delete task.resolved;
  const pending: { id: string; file: File }[] = [];
  for (const file of uploads as File[]) {
    const id = uid();
    const name =
      file.name
        .split(/[\\/]/)
        .pop()!
        .replace(/[\x00-\x1f\x7f]/g, "")
        .trim()
        .slice(0, 200) || "Файл";
    attachments.push({
      id,
      name,
      size: file.size,
      sha256: await sha256(new Uint8Array(await file.arrayBuffer())),
    });
    pending.push({ id, file });
  }
  validateEntity("tasks", task, data);
  if (JSON.stringify(task).length > 20000) throw new HttpError("Запис завеликий");
  const stored: string[] = [];
  try {
    for (const { id, file } of pending) {
      await env.BUCKET.put("deadline-files/" + id, file.stream());
      stored.push("deadline-files/" + id);
    }
    await mutate(env, revision, [{ kind: "tasks", value: task }]);
  } catch (e) {
    if (stored.length) await env.BUCKET.delete(stored);
    throw e;
  }
  // Removed files remain private in R2 so historical backups can restore them.
  return json({ ok: true, id: task.id });
}

export async function exportJournal(context: RequestContext) {
  const { env, url } = context;

  const data = await readData(env);
  return new Response(attendanceXlsx(data, Object.fromEntries(url.searchParams)) as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="spilno-attendance.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}

export async function getArchivedJournal(context: RequestContext) {
  const { env, url } = context;

  const key = url.searchParams.get("key") || "";
  if (!/^excel\/\d{4}-\d{2}-\d{2}\.xlsx$/.test(key)) throw new HttpError("Некоректний файл");
  const o = await env.BUCKET?.get(key);
  if (!o) throw new HttpError("Файл не знайдено", 404);
  return new Response(o.body, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="' + key.slice(6) + '"',
      "Cache-Control": "no-store",
    },
  });
}
