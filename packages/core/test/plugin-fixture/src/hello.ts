import type { RouteHandler } from "@vaporpress/core/vite";

const hello: RouteHandler = (request, { params }) => Response.json({ hello: params["name"], method: request.method });

export default hello;
