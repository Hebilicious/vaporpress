declare module "virtual:vaporpress-acidcat/capabilities" {
  const capabilities: readonly import("./app.ts").AgentCapability[];
  export default capabilities;
}

declare module "virtual:vaporpress-acidcat/content" {
  const content: import("./app.ts").SiteContent;
  export default content;
}
