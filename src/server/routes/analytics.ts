import { canManage, isOwner } from "../../domain/access.ts";
import {
  analyticsDateOffset,
  summarizeAnalytics,
  validAnalyticsEvent,
} from "../../domain/analytics.ts";
import { kyivNow } from "../../domain/index.ts";
import type { RequestContext } from "../http/context";
import { HttpError, json } from "../http/response.ts";
import { db } from "../repositories/database.ts";
import { meta } from "../repositories/metadata.ts";
import { rateLimit, session } from "../security/session.ts";
export async function recordPageView(context: RequestContext) {
  const { request, env } = context;

  if (Number(request.headers.get("content-length") || 0) > 256)
    throw new HttpError("Запит завеликий", 413);
  const raw = await request.text();
  if (raw.length > 256) throw new HttpError("Запит завеликий", 413);
  const event: unknown = JSON.parse(raw);
  if (!validAnalyticsEvent(event)) throw new HttpError("Невідомий розділ");
  if (canManage((await session(request, env))?.role)) return json({ ok: true });
  await rateLimit(request, env, "analytics", 120, 60000);
  const date = kyivNow().date,
    key = `analytics:${date}:${event.page}`;
  await db(env).batch([
    db(env)
      .prepare(
        "INSERT INTO meta(key,value) VALUES(?,json_object('views',1,'entries',?)) ON CONFLICT(key) DO UPDATE SET value=json_object('views',COALESCE(json_extract(meta.value,'$.views'),0)+1,'entries',COALESCE(json_extract(meta.value,'$.entries'),0)+?)",
      )
      .bind(key, Number(event.entry), Number(event.entry)),
    db(env)
      .prepare("INSERT OR IGNORE INTO meta(key,value) VALUES('analyticsStartedAt',?)")
      .bind(date),
    db(env)
      .prepare("DELETE FROM meta WHERE key LIKE 'analytics:%' AND substr(key,11,10)<?")
      .bind(analyticsDateOffset(date, -89)),
  ]);
  return json({ ok: true });
}

export async function getAnalytics(context: RequestContext) {
  const { request, env, url } = context;

  if (!isOwner((await session(request, env))?.role))
    throw new HttpError("Аналітика доступна лише власнику", 403);
  const count = Number(url.searchParams.get("days") || 30);
  if (![7, 30, 90].includes(count)) throw new HttpError("Оберіть 7, 30 або 90 днів");
  const today = kyivNow().date;
  const rows = await db(env)
    .prepare("SELECT key,value FROM meta WHERE key>=? AND key<?")
    .bind(
      "analytics:" + analyticsDateOffset(today, 1 - count) + ":",
      "analytics:" + analyticsDateOffset(today, 1) + ":",
    )
    .all<{ key: string; value: string }>();
  return json({
    ...summarizeAnalytics(rows.results, today, count),
    startedAt: (await meta(env, "analyticsStartedAt")) || null,
  });
}
