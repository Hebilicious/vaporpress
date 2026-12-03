import type { RouteHandler } from "@vaporpress/core/vite";

const text: RouteHandler = async (_request, { params }) => {
  const { texts } = await import("virtual:fixture/texts");
  const found = texts[`/${params["page"] ?? ""}/`];
  return found === undefined ? undefined : new Response(found);
};

export default text;
