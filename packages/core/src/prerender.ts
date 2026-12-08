import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { leanPageChunkMarker, pageChunksId } from "./client/markers.ts";
import type { PageData } from "./page.ts";
import type { RenderedPage } from "./plugin.ts";
import { searchIndexJson, searchMeta, searchText, writeSearchIndex } from "./search-index.ts";

export interface DocumentOptions {
  /** The language of every page. */
  readonly lang?: string;
  /** HTML for the head of every page, such as the icon and the theme color. */
  readonly headHtml?: string;
  /** Changes the HTML of each page after the render, before it is written. */
  readonly transformHtml?: (html: string, page: PageData, build: BuildFiles) => string | Promise<string>;
  /**
   * The modules, relative to the root of the site, that a page needs at once but that the site loads with a dynamic
   * import, such as the layout of the docs. The HTML of the page preloads their chunks, and a link to the page fetches
   * them ahead with the chunk of the page.
   */
  readonly preload?: (page: PageData) => readonly string[];
  /**
   * How each page of the build starts its scripts. `"module"` writes a module script and a `modulepreload` link for
   * each chunk that it imports. `"after-paint"` writes a `preload` link for each chunk, and one inline script that
   * imports the entry after the first paint.
   */
  readonly scripts?: "module" | "after-paint";
}

export interface BuildFiles {
  readonly files: readonly string[];
}

interface ManifestChunk {
  readonly file: string;
  readonly name?: string;
  readonly src?: string;
  readonly isEntry?: boolean;
  readonly imports?: readonly string[];
  readonly css?: readonly string[];
}

type Manifest = Readonly<Record<string, ManifestChunk>>;

interface ServerRender {
  readonly html: string;
  readonly head: string;
  readonly page: PageData;
}

export interface ServerEntry {
  readonly paths: () => readonly string[];
  readonly render: (path: string) => Promise<ServerRender>;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isStringList = (value: unknown): value is readonly string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
const optional = (value: unknown, check: (value: unknown) => boolean): boolean => value === undefined || check(value);

const isManifestChunk = (value: unknown): value is ManifestChunk =>
  isRecord(value) &&
  typeof value["file"] === "string" &&
  optional(value["name"], (name) => typeof name === "string") &&
  optional(value["src"], (src) => typeof src === "string") &&
  optional(value["isEntry"], (entry) => typeof entry === "boolean") &&
  optional(value["imports"], isStringList) &&
  optional(value["css"], isStringList);

const isManifest = (value: unknown): value is Manifest => isRecord(value) && Object.values(value).every((chunk) => isManifestChunk(chunk));

export const isServerEntry = (value: unknown): value is ServerEntry => isRecord(value) && typeof value["paths"] === "function" && typeof value["render"] === "function";

const readManifest = async (outDir: string): Promise<Manifest> => {
  const manifest: unknown = JSON.parse(await readFile(join(outDir, ".vite/manifest.json"), "utf8"));
  if (!isManifest(manifest)) throw new Error("The Vite manifest of the client build has an unknown shape.");
  return manifest;
};

const collect = (manifest: Manifest, key: string, scripts: Set<string>, styles: Set<string>): void => {
  const chunk = manifest[key];
  if (chunk === undefined || scripts.has(chunk.file)) return;
  scripts.add(chunk.file);
  for (const file of chunk.css ?? []) styles.add(file);
  for (const imported of chunk.imports ?? []) collect(manifest, imported, scripts, styles);
};

/**
 * A browser often fires the load event before the first paint, a hidden page (a background tab or a prerender) does not
 * paint, and a page that the back-forward cache restores fires `pageshow` with `persisted` and no new load event.
 */
const afterPaintStarter = (entry: string): string =>
  [
    "<script>{",
    "let started=false;",
    `const start=()=>{if(started)return;started=true;import(${JSON.stringify(entry)})};`,
    'addEventListener("load",start,{once:true});',
    'addEventListener("pageshow",(event)=>{if(event.persisted)start()});',
    "const afterPaint=()=>{",
    'if(document.visibilityState!=="visible")return start();',
    'try{if(!PerformanceObserver.supportedEntryTypes.includes("paint"))return start();',
    'new PerformanceObserver((_,observer)=>{observer.disconnect();start()}).observe({type:"paint",buffered:true})}',
    "catch{start()}",
    "};",
    'document.readyState==="loading"?addEventListener("DOMContentLoaded",afterPaint,{once:true}):afterPaint()',
    "}</script>",
  ].join("");

export const pageUrl = (path: string): string => (path === "/" || path === "/404" ? path : `${path}/`);

type RenderedRoute = ServerRender & { readonly path: string };

const renderRoutes = async (server: ServerEntry): Promise<readonly RenderedRoute[]> => {
  const rendered: RenderedRoute[] = [];
  for (const path of server.paths()) rendered.push({ path, ...(await server.render(pageUrl(path))) });
  return rendered;
};

const renderedPage = ({ path, page, html, head }: RenderedRoute): RenderedPage => ({ url: pageUrl(path), page, html, head, text: searchText(html) });

export const renderPages = async (server: ServerEntry): Promise<readonly RenderedPage[]> => (await renderRoutes(server)).map(renderedPage);

export const outputFile = (outDir: string, path: string): string => {
  if (path === "/404") return join(outDir, "404.html");
  return join(outDir, path, "index.html");
};

export interface PrerenderInput {
  readonly root: string;
  readonly outDir: string;
  readonly serverEntry: string;
  readonly routeFiles: ReadonlyMap<string, string>;
  readonly options: DocumentOptions;
  readonly clientEntryName: string;
  /** Writes the search index of the pages, and names it in the head of each page. */
  readonly search: boolean;
  readonly assetsDir: string;
}

export const prerender = async (input: PrerenderInput): Promise<readonly RenderedPage[]> => {
  const manifest = await readManifest(input.outDir);
  const entryKey = Object.entries(manifest).find(([, chunk]) => chunk.isEntry === true && chunk.name === input.clientEntryName)?.[0];
  if (entryKey === undefined) throw new Error("The manifest has no entry chunk for the client.");
  // Node caches a module by its URL, so a second build in the same process needs a new URL to load the new server build.
  const server: unknown = await import(`${pathToFileURL(input.serverEntry).href}?build=${Date.now()}`);
  if (!isServerEntry(server)) throw new Error("The server build does not export paths and render.");
  const base = "/";
  const entries = await readdir(input.outDir, { withFileTypes: true, recursive: true });
  const files = entries.filter((entry) => entry.isFile()).map((entry) => relative(input.outDir, join(entry.parentPath, entry.name)));
  const build: BuildFiles = { files: files.filter((file) => !file.startsWith(".vite/")).map((file) => `${base}${file}`) };
  const chunkStyles = new Set(Object.values(manifest).flatMap((chunk) => chunk.css ?? []));
  // With `build.cssCodeSplit: false`, Vite writes one stylesheet that no chunk names.
  const sharedStyles = Object.values(manifest)
    .map((chunk) => chunk.file)
    .filter((file) => file.endsWith(".css") && !chunkStyles.has(file));
  const entryScripts = new Set<string>();
  collect(manifest, entryKey, entryScripts, new Set());
  const preloadKeys = (page: PageData): readonly string[] =>
    (input.options.preload?.(page) ?? []).map((module) => {
      const key = relative(input.root, resolve(input.root, module));
      if (manifest[key] === undefined) throw new Error(`The page ${page.path} preloads ${module}, which has no chunk of its own. Import it with a dynamic import.`);
      return key;
    });
  const chunksOf = (keys: readonly string[]): string[] => {
    const scripts = new Set<string>();
    for (const key of keys) collect(manifest, key, scripts, new Set());
    return [...scripts].filter((script) => !entryScripts.has(script));
  };
  const rendered = await renderRoutes(server);
  const pageChunks: Record<string, readonly string[]> = {};
  for (const { path, page } of rendered) {
    const file = input.routeFiles.get(path);
    if (file !== undefined && manifest[file] !== undefined && path !== "/404") pageChunks[pageUrl(path)] = chunksOf([file, ...preloadKeys(page)]).map((chunk) => `${base}${chunk}`);
  }
  const pageChunksJson = `<script type="application/json" id="${pageChunksId}">${JSON.stringify(pageChunks).replaceAll("<", "\\u003c")}</script>`;
  const written: RenderedRoute[] = [];
  for (const route of rendered) {
    const { path, html, head, page } = route;
    const scripts = new Set<string>();
    const styles = new Set<string>(sharedStyles);
    collect(manifest, entryKey, scripts, styles);
    const file = input.routeFiles.get(path);
    const leanKey = file === undefined ? undefined : `${file}?lean`;
    const lean = leanKey === undefined ? undefined : manifest[leanKey];
    if (leanKey !== undefined) collect(manifest, leanKey, scripts, styles);
    for (const key of preloadKeys(page)) collect(manifest, key, scripts, styles);
    const entryFile = manifest[entryKey]?.file ?? "";
    const marker = (script: string): string => (script === lean?.file ? ` ${leanPageChunkMarker}` : "");
    const scriptTags =
      input.options.scripts === "after-paint"
        ? [...[...scripts].map((script) => `<link rel="preload" as="script" crossorigin href="${base}${script}"${marker(script)}>`), afterPaintStarter(`${base}${entryFile}`)]
        : [...[...scripts].filter((script) => script !== entryFile).map((script) => `<link rel="modulepreload" href="${base}${script}"${marker(script)}>`), `<script type="module" src="${base}${entryFile}"></script>`];
    const document = [
      "<!doctype html>",
      `<html lang="${input.options.lang ?? "en"}">`,
      '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
      head,
      input.options.headHtml ?? "",
      ...[...styles].map((style) => `<link rel="stylesheet" href="${base}${style}">`),
      ...scriptTags,
      `</head><body><div id="app">${html}</div>${pageChunksJson}</body></html>`,
    ].join("");
    written.push({ ...route, html: input.options.transformHtml === undefined ? document : await input.options.transformHtml(document, page, build) });
  }
  const pages = written.map(renderedPage);
  const meta = input.search ? searchMeta(await writeSearchIndex(input.outDir, input.assetsDir, searchIndexJson(pages))) : "";
  for (const page of written) {
    const output = outputFile(input.outDir, page.path);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, meta === "" ? page.html : page.html.replace("</head>", `${meta}</head>`));
  }
  return pages;
};
