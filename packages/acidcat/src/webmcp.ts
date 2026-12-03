import { createSession, installWebMcp } from "@acid-cat/core-ts";
import capabilities from "virtual:vaporpress-acidcat/capabilities";
import { agentTarget, contentPath, siteApp, SiteContent } from "./app.ts";

const response = await fetch(contentPath);
if (!response.ok) throw new Error(`${contentPath} answered ${response.status}.`);
const content = SiteContent.parse(await response.json());
installWebMcp(createSession(siteApp(content, capabilities), { target: agentTarget, context: { content } }));
