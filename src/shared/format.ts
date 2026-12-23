import type { Entity } from "../domain/index.ts";

export const fullName = (s: Entity) =>
  [s.lastName, s.firstName, s.middleName].filter(Boolean).join(" ");

export const fileSize = (size: number) =>
  size >= 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} МБ` : `${Math.ceil(size / 1024)} КБ`;

export const deadlineFileUrl = (taskId: string, fileId: string) =>
  `/api/deadline-file?task=${encodeURIComponent(taskId)}&file=${encodeURIComponent(fileId)}`;

// Cache only the display formats used by the UI, never individual dates.
const formatters = new Map<string, Intl.DateTimeFormat>();

export function fmt(
  date: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" },
) {
  const key = JSON.stringify(options);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("uk-UA", { timeZone: "UTC", ...options });
    formatters.set(key, formatter);
  }
  return formatter.format(new Date(date + "T12:00:00Z"));
}

export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
