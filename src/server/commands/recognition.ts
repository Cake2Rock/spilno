import type { Data } from "../../domain/index.ts";
import { saveOcrRule, validateOcrRules } from "../../features/recognition/domain/matching.ts";
import { HttpError } from "../http/response.ts";
import { uid } from "../security/crypto.ts";
import type { ChangeBody, ChangePlan, RecordChange } from "./types.ts";
export function planRecognitionRule(b: ChangeBody, data: Data): ChangePlan {
  const changes: RecordChange[] = [];
  let settings;
  const rules = validateOcrRules(data.settings.ocrRules || [], data.students);
  if (b.operation === "delete") {
    if (typeof b.id !== "string" || !rules.some((rule) => rule.id === b.id))
      throw new HttpError("Правило не знайдено", 404);
    settings = { ...data.settings, ocrRules: rules.filter((rule) => rule.id !== b.id) };
  } else if (b.operation === "save") {
    settings = {
      ...data.settings,
      ocrRules: saveOcrRule(rules, b.value, data.students, uid(), new Date().toISOString()),
    };
  } else throw new HttpError("Невідома дія з правилом");

  return { changes, settings };
}
