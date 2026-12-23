import { kyivNow } from "../../domain/index.ts";
import type { RequestContext } from "../http/context";
import { HttpError, json } from "../http/response.ts";
import { db } from "../repositories/database.ts";
import { meta, setMeta } from "../repositories/metadata.ts";
import { readData, readSnapshot } from "../repositories/records.ts";
import { digest, equal, uid } from "../security/crypto.ts";
import { dailyBackup } from "../services/backups.ts";
import {
  buildDriveArchive,
  validateDriveFolder,
  type DriveArchive,
} from "../services/drive-archive.ts";
import { attendanceXlsx } from "../services/journal-export.ts";
export async function maintainSite(context: RequestContext) {
  const { request, env, url } = context;

  const provided = request.headers.get("X-Spilno-Backup-Token") || "";
  if (!env.BACKUP_SERVICE_TOKEN || !equal(provided, env.BACKUP_SERVICE_TOKEN))
    throw new HttpError("Службовий доступ заборонено", 403);
  if (request.method === "POST") {
    const body = (await request.json()) as any;
    if (body.action === "owner-invite") {
      if (await db(env).prepare("SELECT id FROM accounts WHERE id='owner'").first())
        throw new HttpError("Профіль власника вже існує", 409);
      const token = uid() + uid(),
        expires = Date.now() + 1800000;
      await setMeta(env, "ownerInvitation", JSON.stringify({ hash: await digest(token), expires }));
      return json({ invite: token, expires });
    }
    if (body.action === "drive-config") {
      const folder = validateDriveFolder(body.folderId, body.folderUrl);
      const config = {
        folderId: folder.id,
        folderUrl: folder.url,
        active: body.active === true,
        automationId:
          typeof body.automationId === "string" ? body.automationId.slice(0, 120) : null,
        schedule: "Щодня о 00:00 (Київ)",
        updatedAt: new Date().toISOString(),
      };
      if (config.active && !config.automationId)
        throw new HttpError("Потрібен ідентифікатор збереженого розкладу");
      await setMeta(env, "driveBackupConfig", JSON.stringify(config));
      return json({ ok: true, drive: config });
    }
    if (body.action === "drive-export") {
      if (!env.BUCKET) throw new HttpError("Сховище резервних копій недоступне", 503);
      const date = kyivNow().date;
      const existing = await meta(env, "driveExport:" + date);
      if (existing) return json({ ok: true, archive: JSON.parse(existing) });
      const { data, revision } = await readSnapshot(env);
      const { archive, contents } = await buildDriveArchive(
        data,
        revision,
        new Date().toISOString(),
        uid(),
      );
      for (const file of archive.files) {
        let body: Uint8Array | ReadableStream = contents[file.name];
        if (!body) {
          const fileId = file.name.slice("attachment-".length, -".bin".length);
          const object = await env.BUCKET.get("deadline-files/" + fileId);
          if (!object || object.size !== file.size)
            throw new HttpError("Не вдалося скопіювати вкладення дедлайну", 503);
          body = object.body;
        }
        await env.BUCKET.put(`drive-exports/${archive.id}/${file.name}`, body, {
          httpMetadata: { contentType: file.mimeType },
        });
      }
      await setMeta(env, "driveExport:" + date, JSON.stringify(archive));
      await setMeta(env, "driveExportId:" + archive.id, JSON.stringify(archive));
      return json({ ok: true, archive });
    }
    if (body.action === "drive-result") {
      const folder = validateDriveFolder(body.folderId, body.folderUrl);
      const configured = JSON.parse((await meta(env, "driveBackupConfig")) || "null");
      const stored =
        typeof body.exportId === "string"
          ? await meta(env, "driveExportId:" + body.exportId)
          : null;
      if (!configured || !stored) throw new HttpError("Архів або папку не налаштовано");
      if (body.rootFolderId !== configured.folderId)
        throw new HttpError("Інша папка резервних копій");
      const archive = JSON.parse(stored) as DriveArchive;
      if (!Array.isArray(body.files) || body.files.length !== archive.files.length)
        throw new HttpError("Не всі файли архіву завантажено");
      const ids = new Set<string>();
      for (const file of archive.files) {
        const reported = body.files.find((f: any) => f?.name === file.name);
        if (
          !reported ||
          typeof reported.id !== "string" ||
          !/^[A-Za-z0-9_-]{10,200}$/.test(reported.id) ||
          ids.has(reported.id) ||
          Number(reported.size) !== file.size ||
          reported.sha256 !== file.sha256
        )
          throw new HttpError("Перевірте склад і розміри файлів архіву");
        ids.add(reported.id);
      }
      const result = {
        exportId: archive.id,
        date: archive.date,
        createdAt: archive.createdAt,
        completedAt: new Date().toISOString(),
        folderId: folder.id,
        folderUrl: folder.url,
        folderName: archive.folderName,
        files: body.files.map((f: any) => ({
          name: f.name,
          id: f.id,
          size: Number(f.size),
          sha256: f.sha256,
        })),
      };
      await setMeta(env, "lastDriveArchive", JSON.stringify(result));
      return json({ ok: true, driveArchive: result });
    }
    if (body.action === "register-schedule") {
      await setMeta(env, "backupSchedule", String(body.schedule || "Щодня о 03:00, Europe/Kyiv"));
      return json({
        ok: true,
        schedule: await meta(env, "backupSchedule"),
      });
    }
    const result = await dailyBackup(env);
    if (env.BUCKET)
      await env.BUCKET.put(
        "excel/" + kyivNow().date + ".xlsx",
        attendanceXlsx(await readData(env)),
        {
          httpMetadata: {
            contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
        },
      );
    return json({
      ok: true,
      result,
      lastBackup: await meta(env, "lastBackup"),
    });
  }
  if (request.method === "GET") {
    if (url.searchParams.has("driveExport")) {
      const id = url.searchParams.get("driveExport") || "",
        name = url.searchParams.get("file") || "";
      if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError("Некоректний файл архіву");
      const stored = await meta(env, "driveExportId:" + id);
      if (!stored) throw new HttpError("Архів не знайдено", 404);
      if (!(JSON.parse(stored) as DriveArchive).files.some((file) => file.name === name))
        throw new HttpError("Некоректний файл архіву");
      const object = await env.BUCKET?.get(`drive-exports/${id}/${name}`);
      if (!object) throw new HttpError("Файл архіву не знайдено", 404);
      return new Response(object.body, {
        headers: {
          "Content-Type": object.httpMetadata?.contentType || "application/octet-stream",
          "Content-Disposition": 'attachment; filename="' + name + '"',
          "Content-Length": String(object.size),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    const today = kyivNow().date;
    const backup = await db(env)
      .prepare(
        "SELECT id,created_at,size,mirror_status FROM backups WHERE kind='daily' ORDER BY created_at DESC LIMIT 1",
      )
      .first();
    return json({
      ok: true,
      lastBackup: (await meta(env, "lastBackup")) || null,
      daily: backup,
      excelArchived: !!(await env.BUCKET?.head("excel/" + today + ".xlsx")),
      drive: JSON.parse((await meta(env, "driveBackupConfig")) || "null"),
      lastDriveArchive: JSON.parse((await meta(env, "lastDriveArchive")) || "null"),
    });
  }
  throw new HttpError("Метод не підтримується", 405);
}
