import type { Env } from "../types";
export type RequestContext = { request: Request; env: Env; url: URL; path: string };
export type Route = {
  matches: (context: RequestContext) => boolean;
  access: "public" | "manager";
  handle: (context: RequestContext) => Promise<Response | undefined>;
};
