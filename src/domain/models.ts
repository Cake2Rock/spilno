export type Entity = { id: string; [key: string]: any };

export const kinds = [
  "subjects",
  "teachers",
  "students",
  "lessons",
  "tasks",
  "slots",
  "semesters",
  "attendance",
] as const;

export type Kind = (typeof kinds)[number];

export type Data = Record<Kind, Entity[]> & { settings: Record<string, any> };

export type AttendanceStatus = "present" | "absent";
