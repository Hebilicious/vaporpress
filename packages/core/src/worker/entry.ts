import { routes } from "virtual:vaporpress/routes";
import type { RouteHandler } from "../plugin.ts";

interface LoadedRoute {
  readonly path: string;
  readonly handler: RouteHandler;
}

const isLoadedRoute = (value: unknown): value is LoadedRoute => typeof value === "object" && value !== null && "path" in value && typeof value.path === "string" && "handler" in value && typeof value.handler === "function";

const matchers = routes.map((route) => {
  if (!isLoadedRoute(route)) throw new Error("The module of a worker route has no function as its default export.");
  return { ...route, pattern: new URLPattern({ pathname: route.path }) };
});

export const routePatterns: readonly string[] = matchers.map((route) => route.path);

export const handle = async (request: Request): Promise<Response | undefined> => {
  for (const route of matchers) {
    const match = route.pattern.exec(request.url);
    if (match === null) continue;
    const response = await route.handler(request, { params: match.pathname.groups });
    if (response !== undefined) return response;
  }
  return undefined;
};

export default {
  fetch: async (request: Request): Promise<Response> => (await handle(request)) ?? new Response("Not Found", { status: 404 }),
};
