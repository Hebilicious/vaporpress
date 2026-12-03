import { env as workersEnv } from "cloudflare:workers";
import type { RouteHandler } from "vaporpress/vite";
import { runtime } from "#runtime";

const hasGreeting = (env: unknown): env is { readonly GREETING: string } => typeof env === "object" && env !== null && "GREETING" in env && typeof env.GREETING === "string";

const hasWaitUntil = (ctx: unknown): ctx is { readonly waitUntil: (promise: Promise<unknown>) => void } =>
  typeof ctx === "object" && ctx !== null && "waitUntil" in ctx && typeof ctx.waitUntil === "function";

const hello: RouteHandler = (_request, { params, env, ctx }) => {
  const greeting = hasGreeting(env) ? env.GREETING : undefined;
  return Response.json({ hello: params["name"], greeting, sameEnv: workersEnv["GREETING"] === greeting, waitUntil: hasWaitUntil(ctx), runtime });
};

export default hello;
