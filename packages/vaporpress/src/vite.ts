import { acidcat } from "@vaporpress/acidcat";
import { createVaporpress, siteFiles } from "@vaporpress/core/vite";
import type { VaporpressPlugin } from "@vaporpress/core/vite";

export * from "@vaporpress/core/vite";
export { acidcat, readSkill, readSkills } from "@vaporpress/acidcat";
export type { AcidCatOptions, AiCatalogEntry, AiCatalogOptions, ServiceDocs } from "@vaporpress/acidcat";

/** The plugins that `vaporpress` turns on. A site turns one off with `disablePlugins`, or replaces one with a plugin of the same name. */
export const defaultPlugins: readonly VaporpressPlugin[] = [acidcat(), siteFiles()];

export const vaporpress = createVaporpress(defaultPlugins);
