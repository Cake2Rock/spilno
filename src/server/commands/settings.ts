import { type Data, validateDeadlineLink } from "../../domain/index.ts";
import { HttpError } from "../http/response.ts";
import { uid } from "../security/crypto.ts";
import type { ChangeBody, ChangePlan, RecordChange } from "./types.ts";
export function planDeadlineLink(b: ChangeBody, data: Data): ChangePlan {
  const changes: RecordChange[] = [];
  let settings;
  const links: Array<{ id: string; title: string; url: string }> = Array.isArray(
    data.settings.deadlineLinks,
  )
    ? [...data.settings.deadlineLinks]
    : [];
  if (b.operation === "delete") {
    if (!links.some((link) => link.id === b.id)) throw new HttpError("Посилання не знайдено", 404);
    settings = {
      ...data.settings,
      deadlineLinks: links.filter((link) => link.id !== b.id),
    };
  } else if (b.operation === "save") {
    const value = validateDeadlineLink(b.value);
    if (b.value.id) {
      const index = links.findIndex((link) => link.id === b.value.id);
      if (index < 0) throw new HttpError("Посилання не знайдено", 404);
      links[index] = { id: links[index].id, ...value };
    } else {
      if (links.length >= 40) throw new HttpError("Можна додати до 40 посилань");
      links.push({ id: uid(), ...value });
    }
    settings = { ...data.settings, deadlineLinks: links };
  } else throw new HttpError("Невідома дія з посиланням");

  return { changes, settings };
}
export function planSettings(b: ChangeBody, data: Data): ChangePlan {
  const { group, faculty } = b.value ?? {};
  if (typeof group !== "string" || !group.trim() || group.trim().length > 40)
    throw new HttpError("Укажіть назву групи до 40 символів");
  if (typeof faculty !== "string" || !faculty.trim() || faculty.trim().length > 120)
    throw new HttpError("Укажіть назву факультету до 120 символів");
  return {
    changes: [],
    settings: {
      ...data.settings,
      group: group.trim(),
      faculty: faculty.trim(),
      groupCodeRequired: false,
    },
  };
}
