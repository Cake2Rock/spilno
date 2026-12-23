import type { Data } from "../../../domain/models.ts";
import type { RecordChange } from "../../commands/types.ts";
import type { Env } from "../../types.ts";

export type ClassroomAdapter = {
  admin: (request: Request, env: Env) => Promise<void>;
  readSnapshot: (env: Env) => Promise<{ data: Data; revision: number }>;
  mutate: (env: Env, revision: number, changes: RecordChange[]) => Promise<void>;
};

export type ClientConfig = { clientId: string; clientSecret: string; redirectUri: string };
export type Account = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  email: string;
  accountKey: string;
};
export type PendingAuthorization = {
  hash: string;
  verifier: string;
  createdAt: number;
  clientId: string;
};
export type Course = { id: string; name: string; section?: string };
export type CourseMapping = { courseId: string; subjectId: string; name: string };
export type Settings = { enabled: boolean; mappings: CourseMapping[] };

type Resource = { title?: string; url?: string; alternateLink?: string; formUrl?: string };
type Material = {
  link?: Resource;
  driveFile?: { driveFile?: Resource };
  youtubeVideo?: Resource;
  form?: Resource;
};
export type CourseWork = {
  id: string;
  courseId: string;
  state: string;
  assigneeMode?: string;
  title?: string;
  description?: string;
  alternateLink?: string;
  updateTime?: string;
  dueDate?: { year: number; month: number; day: number };
  dueTime?: { hours?: number; minutes?: number; seconds?: number };
  materials?: Material[];
};
