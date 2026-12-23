import { kyivNow } from "../../domain/index.ts";
import { HttpError } from "../http/response.ts";
import { db } from "../repositories/database.ts";
import { setMeta } from "../repositories/metadata.ts";
import { readData } from "../repositories/records.ts";
import { encoder, uid } from "../security/crypto.ts";
import type { Env } from "../types.ts";

export async function gzip(data: Uint8Array) {
  return new Uint8Array(
    await new Response(
      new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer(),
  );
}

export async function snapshot(env: Env, kind = "manual", now = new Date()) {
  if (!env.BUCKET) throw new HttpError("Сховище резервних копій недоступне", 503);
  const data = await readData(env),
    at = now.toISOString(),
    date = kyivNow(now).date,
    objectId = uid(),
    id = kind === "daily" ? "daily-" + date : objectId,
    objectKey = `backups/${date}/${objectId}.json.gz`;
  const bytes = await gzip(
    encoder.encode(
      JSON.stringify({
        format: "spilno-backup",
        version: 1,
        createdAt: at,
        data,
      }),
    ),
  );
  await env.BUCKET.put(objectKey, bytes, {
    httpMetadata: { contentType: "application/gzip" },
  });
  let mirror = env.BACKUP_MIRROR_URL ? "pending" : "not_configured";
  const saved = await db(env)
    .prepare(
      "INSERT INTO backups(id,created_at,kind,size,object_key,mirror_status) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
    )
    .bind(id, at, kind, bytes.length, objectKey, mirror)
    .run();
  if (!saved.meta.changes) {
    await env.BUCKET.delete(objectKey);
    return { alreadyExists: true, date };
  }
  if (env.BACKUP_MIRROR_URL) {
    try {
      const r = await fetch(env.BACKUP_MIRROR_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/gzip",
          Authorization: "Bearer " + (env.BACKUP_MIRROR_TOKEN || ""),
          "X-Backup-Name": id + ".json.gz",
        },
        body: bytes as BodyInit,
        signal: AbortSignal.timeout(15000),
      });
      mirror = r.ok ? "saved" : "failed";
    } catch {
      mirror = "failed";
    }
    await db(env).prepare("UPDATE backups SET mirror_status=? WHERE id=?").bind(mirror, id).run();
  }
  if (kind === "daily") {
    const old = await db(env)
      .prepare(
        "SELECT id,object_key FROM backups WHERE kind='daily' ORDER BY created_at DESC LIMIT -1 OFFSET 30",
      )
      .all<{ id: string; object_key: string }>();
    for (const b of old.results) {
      await env.BUCKET.delete(b.object_key);
      await db(env).prepare("DELETE FROM backups WHERE id=?").bind(b.id).run();
    }
  }
  await setMeta(env, "lastBackup", at);
  return { id, createdAt: at, kind, size: bytes.length, mirrorStatus: mirror };
}

export async function dailyBackup(env: Env) {
  const now = new Date();
  const date = kyivNow(now).date;
  const row = await db(env)
    .prepare("SELECT created_at FROM backups WHERE kind='daily' ORDER BY created_at DESC LIMIT 1")
    .first<{ created_at: string }>();
  if (row && kyivNow(new Date(row.created_at)).date === date) return { alreadyExists: true, date };
  return snapshot(env, "daily", now);
}
