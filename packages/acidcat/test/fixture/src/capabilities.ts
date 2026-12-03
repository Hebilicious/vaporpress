import { z } from "zod";
import { agentTarget, defineCapabilities, defineCapability, ok } from "@vaporpress/acidcat/capabilities";

const hello = defineCapability({
  id: "site.hello",
  description: "Greet a reader, and count the pages of the site.",
  audience: [agentTarget],
  readOnly: true,
  input: z.object({ name: z.string() }),
  output: z.object({ greeting: z.string() }),
  run: ({ name }, { context }) => ok({ greeting: `Hello ${name}, the site has ${context.content.pages.length} pages.` }),
});

export default defineCapabilities([hello]);
