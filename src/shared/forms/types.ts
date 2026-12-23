import type { Data, Entity, Kind } from "../../domain/index.ts";

export type Attachment = { id: string; name: string; size: number };
export type TypeLink = { type: string; url: string; accessCode?: string };
export type TimeLink = { start: string; url: string };

// New records do not yet have an id. Preserve fields supplied by integrations on edits.
export type Draft = Partial<Entity> & {
  attachments?: Attachment[];
  typeLinks?: TypeLink[];
  timeLinks?: TimeLink[];
};

export type LessonOptions = {
  repeat: string;
  repeatUntil: string;
  scope: string;
  homework: { title: string; dueDate: string; dueTime: string };
};

export type FileChanges = { files: File[]; removeFiles: string[] };
export type FormSubmission = LessonOptions & FileChanges & { value: Draft };
export type FormProps = {
  kind: Kind;
  defaults: Draft;
  data: Data;
  fields: Field[];
  busy: boolean;
  conflict: boolean;
  close: () => void;
  remove: () => void;
  save: (submission: FormSubmission) => void;
};

export type Modal = {
  type: string;
  kind?: Kind;
  value?: any;
  lesson?: Entity;
  task?: Entity;
  subject?: Entity;
};

export type Field = {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: { id: string; name: string }[];
  wide?: boolean;
  hint?: string;
};
