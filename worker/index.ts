import handler from "vinext/server/fetch-handler";
import { handleApi } from "../src/server/http/router";
import { handleMcp } from "../src/server/mcp";
import { SITE_VERSION } from "../src/shared/site-version";
export default {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const path = new URL(request.url).pathname;
    if (path === "/api/version") {
      if (!["GET", "HEAD"].includes(request.method))
        return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
      return new Response(
        request.method === "HEAD" ? null : JSON.stringify({ version: SITE_VERSION }),
        { headers: { "Content-Type": "application/json", "Cache-Control": "no-store, max-age=0" } },
      );
    }
    if (path.startsWith("/api/")) return handleApi(request, env);
    if (path === "/mcp" && request.method === "POST") return handleMcp(request, env);
    return handler.fetch(request, env, ctx);
  },
};
