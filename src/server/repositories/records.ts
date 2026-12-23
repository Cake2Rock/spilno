import { type Data, defaultSettings, type Entity, type Kind, kinds } from "../../domain/index.ts";
import { demoData } from "../../fixtures/demo-data.ts";
import { revisionConflict } from "../http/response.ts";
import { uid } from "../security/crypto.ts";
import type { Env } from "../types.ts";
import { db } from "./database.ts";
import { meta } from "./metadata.ts";

export function insert(env: Env, kind: string, item: Entity, ignore = false) {
  return db(env)
    .prepare(
      `INSERT ${ignore ? "OR IGNORE " : ""}INTO records(key,kind,id,data,updated_at) VALUES(?,?,?,?,?)${ignore ? "" : " ON CONFLICT(key) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at"}`,
    )
    .bind(kind + ":" + item.id, kind, item.id, JSON.stringify(item), new Date().toISOString());
}

export async function ensureSeed(env: Env) {
  if (await meta(env, "initialized")) return;
  const data = demoData();
  const stmts = kinds.flatMap((k) => data[k].map((v) => insert(env, k, v, true)));
  stmts.push(
    db(env)
      .prepare("INSERT OR IGNORE INTO meta(key,value) VALUES(?,?)")
      .bind("settings", JSON.stringify(data.settings)),
    db(env).prepare("INSERT OR IGNORE INTO meta(key,value) VALUES('revision','1')"),
    db(env).prepare("INSERT OR IGNORE INTO meta(key,value) VALUES('write_token','')"),
    db(env).prepare("INSERT OR IGNORE INTO meta(key,value) VALUES('initialized','1')"),
  );
  await db(env).batch(stmts);
}

export async function readSnapshot(
  env: Env,
  scope: "full" | "visitor" = "full",
): Promise<{ data: Data; revision: number }> {
  await ensureSeed(env);
  const records =
    scope === "visitor"
      ? `SELECT kind,data FROM records
         WHERE kind <> 'attendance'
           AND (kind <> 'tasks' OR NOT COALESCE(json_extract(data, '$.classroomSource.hidden'), 0))
         ORDER BY key`
      : "SELECT kind,data FROM records ORDER BY key";
  const [rows, metadata] = await db(env).batch([
    db(env).prepare(records),
    db(env).prepare("SELECT key,value FROM meta WHERE key IN ('settings','revision')"),
  ]);
  const data = Object.fromEntries(kinds.map((k) => [k, []])) as unknown as Data;
  for (const r of rows.results as { kind: Kind; data: string }[])
    if (kinds.includes(r.kind)) data[r.kind].push(JSON.parse(r.data));
  const values = Object.fromEntries(
    (metadata.results as { key: string; value: string }[]).map((v) => [v.key, v.value]),
  );
  data.settings = {
    ...defaultSettings,
    ...JSON.parse(values.settings || "{}"),
  };
  if (scope === "visitor") delete data.settings.ocrRules;
  return { data, revision: Number(values.revision) };
}

export async function readData(env: Env): Promise<Data> {
  return (await readSnapshot(env)).data;
}

export const guard = (token: string) =>
  `(SELECT value FROM meta WHERE key='write_token')='${token}'`;

export async function mutate(
  env: Env,
  revision: number,
  changes: { kind: Kind; value?: Entity; id?: string; remove?: boolean }[],
  settings?: Record<string, any>,
  metadata: { key: string; value: string }[] = [],
) {
  const token = uid(),
    g = guard(token),
    time = new Date().toISOString();
  const stmts = [
    db(env)
      .prepare(
        "UPDATE meta SET value=? WHERE key='write_token' AND (SELECT value FROM meta WHERE key='revision')=?",
      )
      .bind(token, String(revision)),
  ];
  // Bound each JSON parameter while keeping restores in one atomic D1 batch.
  // This avoids one SQL query per historical attendance record.
  for (let offset = 0; offset < changes.length; offset += 100) {
    const chunk = changes.slice(offset, offset + 100);
    const removed = chunk.filter((c) => c.remove).map((c) => c.kind + ":" + c.id);
    const saved = chunk
      .filter((c) => !c.remove)
      .map((c) => ({ kind: c.kind, id: c.value!.id, data: c.value }));
    if (removed.length)
      stmts.push(
        db(env)
          .prepare(`DELETE FROM records WHERE key IN (SELECT value FROM json_each(?)) AND ${g}`)
          .bind(JSON.stringify(removed)),
      );
    if (saved.length)
      stmts.push(
        db(env)
          .prepare(
            `INSERT INTO records(key,kind,id,data,updated_at) SELECT json_extract(value,'$.kind')||':'||json_extract(value,'$.id'),json_extract(value,'$.kind'),json_extract(value,'$.id'),json_extract(value,'$.data'),? FROM json_each(?) WHERE ${g} ON CONFLICT(key) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at`,
          )
          .bind(time, JSON.stringify(saved)),
      );
  }
  if (settings)
    stmts.push(
      db(env)
        .prepare(`UPDATE meta SET value=? WHERE key='settings' AND ${g}`)
        .bind(JSON.stringify(settings)),
    );
  for (const item of metadata)
    stmts.push(
      db(env)
        .prepare(
          `INSERT INTO meta(key,value) SELECT ?,? WHERE ${g} ON CONFLICT(key) DO UPDATE SET value=excluded.value`,
        )
        .bind(item.key, item.value),
    );
  stmts.push(
    db(env).prepare(`UPDATE meta SET value=CAST(value AS INTEGER)+1 WHERE key='revision' AND ${g}`),
  );
  const result = await db(env).batch(stmts);
  if (!result[0].meta.changes) throw revisionConflict();
}
