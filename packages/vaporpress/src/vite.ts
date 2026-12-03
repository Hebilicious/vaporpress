import { createVaporpress } from "@vaporpress/core/vite";
import type { VaporpressPlugin } from "@vaporpress/core/vite";

export * from "@vaporpress/core/vite";

/** The plugins that `vaporpress` turns on. A site turns one off with `disablePlugins`. */
export const defaultPlugins: readonly VaporpressPlugin[] = [];

export const vaporpress = createVaporpress(defaultPlugins);
