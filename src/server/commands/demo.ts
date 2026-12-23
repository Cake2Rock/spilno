import type { Data, Kind } from "../../domain/index.ts";
import { HttpError } from "../http/response.ts";
import type { ChangeBody, ChangePlan, RecordChange } from "./types.ts";
export function planClearDemo(b: ChangeBody, data: Data): ChangePlan {
  const changes: RecordChange[] = [];
  let settings;
  if (!data.settings.demo) throw new HttpError("Демонстраційні дані вже видалено");

  for (const k of ["subjects", "teachers", "lessons", "tasks", "attendance", "students"] as Kind[])
    for (const v of data[k]) changes.push({ kind: k, id: v.id, remove: true });
  settings = { ...data.settings, demo: false, ocrRules: [] };

  return { changes, settings };
}
