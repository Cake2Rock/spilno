import { HttpError } from "../http/response.ts";
import type { Env } from "../types.ts";

export const db = (env: Env) => {
  if (!env.DB) throw new HttpError("База даних тимчасово недоступна", 503);
  return env.DB;
};
