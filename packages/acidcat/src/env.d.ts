declare module "virtual:vaporpress-acidcat/capabilities" {
  const capabilities: readonly import("./app.ts").AgentCapability[];
  export default capabilities;
}

declare module "virtual:vaporpress-acidcat/content" {
  const content: import("./app.ts").SiteContent;
  export default content;
}

declare module "virtual:vaporpress-acidcat/mcp" {
  const mcp: {
    readonly name: string | null;
    readonly version: string;
    readonly skills: import("@acid-cat/core-ts").Skills;
    readonly serviceDocs: import("./app.ts").ServiceDocs;
    readonly sitemap: boolean;
    readonly aiCatalog: import("./app.ts").AiCatalogOptions;
    readonly skillDescriptions: Readonly<Record<string, string>>;
  };
  export default mcp;
}
