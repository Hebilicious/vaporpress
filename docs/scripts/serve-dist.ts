import { readdir, readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, relative } from "node:path";
import { brotliCompressSync } from "node:zlib";

const types: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".xml": "application/xml",
};
const dist = new URL("../dist/", import.meta.url).pathname;

export const listen = async (target: Server) => {
  await new Promise<void>((resolve) => target.listen(0, "127.0.0.1", resolve));
  const address: AddressInfo | string | null = target.address();
  if (address === null || typeof address === "string") throw new Error("The server has no port.");
  return address.port;
};

export const serveDist = async () => {
  const files = new Map<string, Buffer>();
  for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) files.set(`/${relative(dist, join(entry.parentPath, entry.name))}`, await readFile(join(entry.parentPath, entry.name)));
  }
  const server = createServer((request, response) => {
    const pathname = new URL(request.url ?? "/", "http://site").pathname;
    const path = [pathname, `${pathname.replace(/\/$/, "")}/index.html`].find((candidate) => files.has(candidate)) ?? "/404.html";
    const body = files.get(path) ?? Buffer.alloc(0);
    const type = types[extname(path)] ?? "application/octet-stream";
    const compress = /^(text|application)\/|svg/.test(type) && (request.headers["accept-encoding"] ?? "").includes("br");
    response.writeHead(path === "/404.html" ? 404 : 200, {
      "Content-Type": type,
      "Cache-Control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate",
      ...(compress ? { "Content-Encoding": "br", Vary: "Accept-Encoding" } : {}),
    });
    response.end(compress ? brotliCompressSync(body) : body);
  });
  return { origin: `http://localhost:${await listen(server)}`, close: () => new Promise((resolve) => server.close(resolve)) };
};
