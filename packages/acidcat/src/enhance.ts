import type { SiteEnhance } from "@vaporpress/core/client";

const enhance: SiteEnhance = () => {
  if (typeof document === "undefined") return;
  if ("modelContext" in document || "modelContext" in navigator) void import("./webmcp.ts");
};

export default enhance;
