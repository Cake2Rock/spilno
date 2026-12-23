import { HttpError } from "../../http/response.ts";
import type { Account, ClientConfig, Course, CourseWork } from "./types.ts";

const BASE = "https://classroom.googleapis.com/v1/";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const MAX_ITEMS = 1000;
type GoogleToken = { access_token: string; refresh_token?: string; expires_in?: number };

async function google<T>(url: string, options: RequestInit = {}) {
  const r = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  if (!r.ok) {
    if (r.status === 401 || (r.status === 400 && url === TOKEN_URL))
      throw new HttpError("Google відкликав доступ. Підключіть Classroom знову.", 401);
    if (r.status === 403)
      throw new HttpError(
        "Google не надав доступ: перевірте Classroom API, дозволи застосунку та доступ до курсу.",
        403,
      );
    throw new HttpError(
      `Google Classroom тимчасово недоступний (${r.status}). Повторіть синхронізацію.`,
      502,
    );
  }
  return r.json() as Promise<T>;
}

export function requestToken(config: ClientConfig, grant: Record<string, string>) {
  return google<GoogleToken>(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      ...grant,
    }),
  });
}
export async function revokeToken(account: Account) {
  try {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      body: new URLSearchParams({ token: account.refreshToken }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    /* Local credentials are removed even when Google is unavailable. */
  }
}
export function profile(accessToken: string) {
  return google<{ sub?: string; email?: string }>(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: { Authorization: "Bearer " + accessToken },
    },
  );
}

// OAuth may omit or canonicalize scopes. Check effective read access on the first course.
export async function verifyAccess(account: Account) {
  const headers = { Authorization: "Bearer " + account.accessToken };
  const accessible = await google<{ courses?: Pick<Course, "id">[] }>(
    BASE + "courses?pageSize=1&courseStates=ACTIVE&fields=courses(id)",
    { headers },
  );
  const firstCourse = accessible.courses?.[0]?.id;
  if (firstCourse)
    await google(
      BASE +
        `courses/${encodeURIComponent(firstCourse)}/courseWork?pageSize=1&courseWorkStates=PUBLISHED&fields=courseWork(id)`,
      { headers },
    );
}

type Pages = { courses: Course; courseWork: CourseWork };
type Page<F extends keyof Pages> = { nextPageToken?: string } & Partial<Record<F, Pages[F][]>>;
async function list<F extends keyof Pages>(
  account: Account,
  path: string,
  field: F,
  params: Record<string, string>,
  deadline: number,
) {
  const items: Pages[F][] = [];
  let next = "";
  do {
    if (Date.now() > deadline)
      throw new HttpError("Google відповідає надто довго. Повторіть синхронізацію.", 504);
    const url = new URL(BASE + path);
    for (const [key, value] of Object.entries({
      ...params,
      pageSize: "100",
      ...(next ? { pageToken: next } : {}),
    }))
      url.searchParams.set(key, value);
    const result = await google<Page<F>>(url.href, {
      headers: { Authorization: "Bearer " + account.accessToken },
    });
    items.push(...(result[field] || []));
    next = result.nextPageToken || "";
    if (items.length > MAX_ITEMS)
      throw new HttpError("Забагато записів у Classroom для однієї синхронізації");
  } while (next);
  return items;
}
export const syncDeadline = () => Date.now() + 120000;
export const activeCourses = (account: Account) =>
  list(account, "courses", "courses", { courseStates: "ACTIVE" }, syncDeadline());
export const publishedWork = (account: Account, courseId: string, deadline: number) =>
  list(
    account,
    "courses/" + encodeURIComponent(courseId) + "/courseWork",
    "courseWork",
    { courseWorkStates: "PUBLISHED" },
    deadline,
  );
