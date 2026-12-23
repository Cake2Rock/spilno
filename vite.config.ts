import vinext from "vinext";
import { defineConfig } from "vite";
import { bindings } from "./config/bindings.ts";
import "./scripts/environment.mjs";
export default defineConfig(async () => {
  const { cloudflare } = await import("@cloudflare/vite-plugin");
  return {
    server: { host: "127.0.0.1", port: 5180, strictPort: true },
    plugins: [
      vinext(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        inspectorPort: false,
        config: bindings,
      }),
    ],
  };
});
