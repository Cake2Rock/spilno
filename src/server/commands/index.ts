import type { Data } from "../../domain/models.ts";
import { planAttendance, planAttendanceBatch } from "./attendance.ts";
import { planClearDemo } from "./demo.ts";
import { planEntityChange } from "./entities.ts";
import { planRecognitionRule } from "./recognition.ts";
import { planDeadlineLink, planSettings } from "./settings.ts";
import type { ChangeBody, ChangePlan } from "./types.ts";
const planners: Record<string, (body: ChangeBody, data: Data) => ChangePlan> = {
  "ocr-rule": planRecognitionRule,
  "clear-demo": planClearDemo,
  "deadline-link": planDeadlineLink,
  settings: planSettings,
  "attendance-batch": planAttendanceBatch,
  attendance: planAttendance,
};
export function planChange(body: ChangeBody, data: Data): ChangePlan {
  return (planners[body.action] ?? planEntityChange)(body, data);
}
