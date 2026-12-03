import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { definePlugin, vaporpress } from "vaporpress/vite";
import { cloudflare } from "../../src/index.ts";

const root = fileURLToPath(new URL(".", import.meta.url));

const hello = definePlugin({
  name: "hello",
  routes: [{ path: "/hello/:name?", module: fileURLToPath(new URL("src/hello.ts", import.meta.url)) }],
});

const worker = { name: "vaporpress-fixture", compatibilityDate: "2026-11-01" } as const;

const sites = {
  production: { root, app: "src/app.ts", plugins: [hello, cloudflare({ worker: { ...worker, env: { GREETING: { type: "text", value: "Hello from env" } } } })] },
  routes: { root, app: "src/app.ts", disablePlugins: ["acidcat"], plugins: [hello, cloudflare({ worker })] },
  static: { root, app: "src/app.ts", disablePlugins: ["acidcat"], plugins: [cloudflare({ worker: { ...worker, assets: { runWorkerFirst: ["/feed.xml"] } } })] },
};

export default defineConfig(({ mode }) => ({
  plugins: vaporpress(mode === "routes" || mode === "static" ? sites[mode] : sites.production),
}));
