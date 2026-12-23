import { isOwner } from "../domain/access.ts";
import { kyivNow } from "../domain/index.ts";
import { checkRequestOrigin } from "./http/request.ts";
import { HttpError, json } from "./http/response.ts";
import { meta } from "./repositories/metadata.ts";
import { readData } from "./repositories/records.ts";
import { session } from "./security/session.ts";
import { dailyBackup } from "./services/backups.ts";
import { attendanceXlsx } from "./services/journal-export.ts";
import type { Env } from "./types.ts";

export async function handleMcp(request: Request, env: Env) {
  try {
    const body = (await request.json()) as any;
    const base = { jsonrpc: "2.0", id: body.id ?? null };
    if (body.method === "server/discover")
      return json({
        ...base,
        result: {
          supportedVersions: ["2026-07-28"],
          capabilities: { tools: {} },
        },
      });
    if (body.method === "initialize")
      return json({
        ...base,
        result: {
          protocolVersion: "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: { name: "spilno-backups", version: "1.0.0" },
        },
      });
    if (body.method === "tools/list")
      return json({
        ...base,
        result: {
          tools: [
            {
              name: "create_daily_backup",
              description:
                "Створити захищену щоденну резервну копію та зберегти Excel-журнал. Доступно лише власнику.",
              inputSchema: {
                type: "object",
                properties: {},
                additionalProperties: false,
              },
            },
            {
              name: "backup_status",
              description: "Перевірити дату останньої резервної копії. Доступно лише власнику.",
              inputSchema: {
                type: "object",
                properties: {},
                additionalProperties: false,
              },
            },
          ],
        },
      });
    if (body.method?.startsWith("notifications/")) return new Response(null, { status: 202 });
    if (body.method === "tools/call") {
      checkRequestOrigin(request);
      if (!isOwner((await session(request, env))?.role))
        throw new HttpError("Потрібен підтверджений обліковий запис власника сайту.", 403);
      let result;
      if (body.params?.name === "create_daily_backup") {
        result = await dailyBackup(env);
        if (env.BUCKET) {
          const data = await readData(env);
          await env.BUCKET.put("excel/" + kyivNow().date + ".xlsx", attendanceXlsx(data), {
            httpMetadata: {
              contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            },
          });
        }
      } else if (body.params?.name === "backup_status")
        result = { lastBackup: (await meta(env, "lastBackup")) || null };
      else throw new Error("Невідомий інструмент");
      return json({
        ...base,
        result: { content: [{ type: "text", text: JSON.stringify(result) }] },
      });
    }
    return json({
      ...base,
      error: { code: -32601, message: "Method not found" },
    });
  } catch (e) {
    return json({
      jsonrpc: "2.0",
      id: null,
      result: {
        isError: true,
        content: [{ type: "text", text: e instanceof Error ? e.message : "Помилка" }],
      },
    });
  }
}
