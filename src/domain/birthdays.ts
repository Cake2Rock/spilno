import { eligible } from "./lessons.ts";
import type { Entity } from "./models.ts";

export function validBirthday(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value) &&
    new Date("2000-" + value + "T12:00:00Z").toISOString().slice(5, 10) === value
  );
}

export function birthdaysOn(students: Entity[], today: string): Entity[] {
  const day = today.slice(5),
    nonLeap = new Date(Date.UTC(Number(today.slice(0, 4)), 2, 0)).getUTCDate() === 28;
  return students
    .filter(
      (s) =>
        validBirthday(s.birthday) &&
        eligible(s, { id: "birthday", date: today }) &&
        (s.birthday === day || (s.birthday === "02-29" && day === "02-28" && nonLeap)),
    )
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
}

export function birthdayLabel(value: unknown): string {
  return validBirthday(value)
    ? new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", timeZone: "UTC" }).format(
        new Date("2000-" + value + "T12:00:00Z"),
      )
    : "—";
}
