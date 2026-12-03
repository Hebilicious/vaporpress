import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { definePlugin, vaporpress } from "vaporpress/vite";
import { cloudflare } from "../../src/index.ts";

const root = fileURLToPath(new URL(".", import.meta.url));

const hello = definePlugin({
  name: "hello",
  routes: [{ path: "/hello/:name", module: fileURLToPath(new URL("src/hello.ts", import.meta.url)) }],
});

const worker = { name: "vaporpress-fixture", compatibilityDate: "2026-11-01" } as const;

export default defineConfig(({ mode }) => ({
  plugins: vaporpress(
    mode === "static"
      ? { root, app: "src/app.ts", disablePlugins: ["acidcat"], plugins: [cloudflare({ worker })] }
      : { root, app: "src/app.ts", plugins: [hello, cloudflare({ worker: { ...worker, env: { GREETING: { type: "text", value: "Hello from env" } } } })] },
  ),
}));
