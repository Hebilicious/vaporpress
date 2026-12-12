import { globSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname, extname, join, matchesGlob, relative, resolve } from "node:path";
import { buffer } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import type { Options as VueOptions } from "@vitejs/plugin-vue";
import { isRunnableDevEnvironment } from "vite";
import type { DevEnvironment, Plugin, PluginOption, ViteBuilder } from "vite";
import vueRouter from "vue-router/vite";
import { dataPlugin } from "./data.ts";
import { routerWithoutGlobalComponents } from "./router-components.ts";
import { imagePlugin } from "./images.ts";
import type { ImageOptions } from "./images.ts";
import { leanTemplates } from "./lean.ts";
import { compileMarkdown } from "./markdown.ts";
import type { MarkdownOptions } from "./markdown.ts";
import { isServerEntry, prerender, renderPages } from "./prerender.ts";
import type { DocumentOptions } from "./prerender.ts";
import { searchIndexJson, searchMeta } from "./search-index.ts";
import { devPageUrl, devSearchIndexUrl } from "./search-shared.ts";
import { appModuleCode, pluginRoutes, routesModuleCode, selectPlugins } from "./plugin.ts";
import type { PluginContext, PluginFile, RenderedPage, VaporpressPlugin } from "./plugin.ts";

export type { BuildFiles } from "./prerender.ts";
export { definePlugin } from "./plugin.ts";
export type { PluginContext, PluginFile, PluginFilesContext, PluginHead, RenderedPage, RouteContext, RouteHandler, VaporpressPlugin, WorkerRoute } from "./plugin.ts";
export { pageMarkdown } from "./page-markdown.ts";
export { siteFiles } from "./site-files.ts";
export type { CardInput, SiteFilesOptions } from "./site-files.ts";
export type { CardImage, PageImage } from "./site-head.ts";
export { inlineScript } from "./inline-script.ts";
export { pageContent } from "./search-index.ts";
export type { PageContentOptions } from "./search-index.ts";

export interface VaporpressOptions extends DocumentOptions {
  /** The public URL of the site, such as `https://docs.example.com`. The plugins read it from their context. */
  readonly site?: string;
  /** The folder of the site. The default is the folder where Vite runs. */
  readonly root?: string;
  /** The module whose default export is the site, from `defineSite`. The path is relative to the root of Vite. */
  readonly app: string;
  /** The folder of the pages, relative to the root of Vite. Each `.md` and `.vue` file in it is a route. */
  readonly pages?: string;
  /** Globs of files in the folder of the pages that are not pages, relative to that folder. */
  readonly exclude?: readonly string[];
  readonly markdown?: MarkdownOptions;
  /** Pages whose files are outside the folder of the pages, such as the files of a specification in another folder of the repository. */
  readonly extraPages?: () => readonly ExtraPage[] | Promise<readonly ExtraPage[]>;
  /** The image service: WebP files at several widths, and the size of each image. `false` keeps each image as it is. */
  readonly images?: false | ImageOptions;
  /** Runs after the build has written every page, with the folder of the build. */
  readonly afterBuild?: (outDir: string) => void | Promise<void>;
  /** Indexes the content of each built page for `loadSearch` of `vaporpress/search`. A page marks its content with the attribute `data-search`. */
  readonly search?: boolean;
  /** Options for `@vitejs/plugin-vue`. The framework compiles every component in Vapor mode. */
  readonly vue?: VueOptions;
  readonly alwaysRenderSlots?: readonly string[];
  /** The Markdown file of a page, by the URL of the page, such as `{ "/": "src/home.md" }`. The path is relative to the root of the site. The plugins use the content of the file in place of the Markdown that they make from the HTML of the page. */
  readonly pageMarkdownFiles?: Readonly<Record<string, string>>;
  /** The plugins of the site. They run after the default plugins. */
  readonly plugins?: readonly VaporpressPlugin[];
  /** The names of the default plugins to turn off. */
  readonly disablePlugins?: readonly string[];
}

export interface ExtraPage {
  /** The path of the route, such as `/spec/catalog`. */
  readonly path: string;
  /** The absolute path of the `.md` or `.vue` file of the page. */
  readonly file: string;
}

// The npm package runs this module from dist/, and Vite compiles the entries from the sources in src/.
const clientEntry = fileURLToPath(new URL("../src/client/entry-client.ts", import.meta.url));
const serverEntry = fileURLToPath(new URL("../src/client/entry-server.ts", import.meta.url));
const workerEntry = fileURLToPath(new URL("../src/worker/entry.ts", import.meta.url));
const appModule = "virtual:vaporpress/app";
const resolvedAppModule = `\0${appModule}`;
const routesModule = "virtual:vaporpress/routes";
const resolvedRoutesModule = `\0${routesModule}`;
export const clientEntryName = "vaporpress";
const leanQuery = "?lean";

const splitId = (id: string): { readonly file: string; readonly query: string } => {
  const index = id.indexOf("?");
  return index === -1 ? { file: id, query: "" } : { file: id.slice(0, index), query: id.slice(index) };
};

const fileTypes: Readonly<Record<string, string>> = {
  ".xml": "application/xml",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
};

const isPageFile = (file: string): boolean => file.endsWith(".md") || file.endsWith(".vue");

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

interface WorkerEntry {
  readonly handle: (request: Request) => Promise<Response | undefined>;
}

const isWorkerEntry = (value: unknown): value is WorkerEntry => isRecord(value) && typeof value["handle"] === "function";

const runnerImport = async (environment: DevEnvironment | undefined, entry: string): Promise<unknown> => {
  if (environment === undefined || !isRunnableDevEnvironment(environment)) throw new Error(`The dev server has no module runner for ${entry}.`);
  return environment.runner.import(entry);
};

const toRequest = async (request: IncomingMessage): Promise<Request> => {
  const headers = new Headers();
  for (let index = 0; index + 1 < request.rawHeaders.length; index += 2) headers.append(request.rawHeaders[index] ?? "", request.rawHeaders[index + 1] ?? "");
  const method = request.method ?? "GET";
  const body = method === "GET" || method === "HEAD" ? null : await buffer(request);
  return new Request(new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`), { method, headers, body });
};

const sendResponse = async (answer: Response, response: ServerResponse): Promise<void> => {
  response.statusCode = answer.status;
  answer.headers.forEach((value, name) => response.appendHeader(name, value));
  const reader = answer.body?.getReader();
  for (let part = await reader?.read(); part !== undefined && !part.done; part = await reader?.read()) response.write(part.value);
  response.end();
};

const writePluginFiles = async (outDir: string, files: readonly PluginFile[]): Promise<void> => {
  for (const file of files) {
    const output = join(outDir, file.path);
    if (!output.startsWith(`${outDir}/`)) throw new Error(`A plugin writes ${file.path}, which is outside the folder of the build.`);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, file.content);
  }
};

const devDocument = (options: VaporpressOptions): string =>
  [
    "<!doctype html>",
    `<html lang="${options.lang ?? "en"}">`,
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    options.headHtml ?? "",
    options.search === true ? searchMeta(devSearchIndexUrl) : "",
    "</head>",
    `<body><div id="app"></div><script type="module" src="/@fs${clientEntry}"></script></body>`,
    "</html>",
  ].join("");

/** Makes the `vaporpress` function of a package whose default plugins are `defaults`. A site turns a default plugin off with `disablePlugins`. */
export const createVaporpress = (defaults: readonly VaporpressPlugin[]) => (options: VaporpressOptions): PluginOption[] => {
  const plugins = selectPlugins(defaults, options.plugins ?? [], options.disablePlugins ?? []);
  const hasRoutes = pluginRoutes(plugins).length > 0;
  const hasFiles = plugins.some((plugin) => plugin.files !== undefined);
  const siteRoot = resolve(options.root ?? process.cwd());
  const pluginContext: PluginContext = { site: options.site };
  const llms = plugins.flatMap((plugin) => (plugin.llms === undefined ? [] : [plugin.llms]));
  const withMarkdownFiles = async (pages: readonly RenderedPage[]): Promise<readonly RenderedPage[]> => {
    const files = options.pageMarkdownFiles ?? {};
    const missing = Object.keys(files).filter((url) => !pages.some((page) => page.url === url));
    if (missing.length > 0) throw new Error(`pageMarkdownFiles names ${missing.join(", ")}, which the site has no page for.`);
    return Promise.all(pages.map(async (page) => {
      const file = files[page.url];
      return file === undefined ? page : { ...page, markdown: await readFile(resolve(siteRoot, file), "utf8") };
    }));
  };
  const pluginFiles = async (rendered: readonly RenderedPage[]): Promise<readonly PluginFile[]> => {
    const pages = await withMarkdownFiles(rendered);
    const lists = await Promise.all(plugins.map(async (plugin) => (await plugin.files?.({ ...pluginContext, root: siteRoot, pages, llms })) ?? []));
    return lists.flat();
  };
  const pagesDir = resolve(siteRoot, options.pages ?? "pages");
  const routeFiles = new Map<string, string>();
  const slotComponents = new Set(options.alwaysRenderSlots);
  let markdownOptions: MarkdownOptions = { root: siteRoot, ...options.markdown };
  let extraPages: Promise<readonly ExtraPage[]> | undefined;
  const readExtraPages = (): Promise<readonly ExtraPage[]> => {
    extraPages ??= Promise.resolve(options.extraPages?.() ?? []).then((pages) => {
      for (const page of pages) routeFiles.set(page.path, relative(siteRoot, page.file));
      return pages;
    });
    return extraPages;
  };

  const markdown: Plugin = {
    name: "vaporpress:markdown",
    enforce: "pre",
    configResolved(config) {
      if (options.images === false) return;
      markdownOptions = { root: siteRoot, ...options.markdown, images: config.publicDir === "" ? {} : { publicDir: config.publicDir } };
    },
    async transform(code, id) {
      const { file, query } = splitId(id);
      if (!file.endsWith(".md") || (query !== "" && query !== leanQuery)) return undefined;
      const { sfc } = await compileMarkdown(code, file, markdownOptions);
      return { code: sfc, map: null };
    },
    handleHotUpdate(context) {
      if (!context.file.endsWith(".md")) return;
      const read = context.read;
      context.read = async () => (await compileMarkdown(await read(), context.file, markdownOptions)).sfc;
    },
  };

  const core: Plugin = {
    name: "vaporpress:core",
    sharedDuringBuild: true,
    config(_, { command }) {
      return {
        root: siteRoot,
        appType: "custom",
        resolve: { dedupe: ["vue", "vue-router"] },
        builder: { sharedConfigBuild: true },
        build: { manifest: true },
        // Vite names the entry of a server environment `.mjs` when the package.json of the site has no "type": "module".
        environments: {
          client: { build: { manifest: true, rollupOptions: { input: { [clientEntryName]: clientEntry } } } },
          ssr: {
            build: {
              outDir: join(siteRoot, "node_modules/.vaporpress/server"),
              emptyOutDir: true,
              copyPublicDir: false,
              rollupOptions: { input: { server: serverEntry }, output: { entryFileNames: "[name].js" } },
            },
          },
          ...(hasRoutes
            ? {
                worker: {
                  consumer: "server",
                  // The module runner of Vite evaluates only ES modules, so in dev Node loads the CommonJS dependencies.
                  ...(command === "build" ? { resolve: { noExternal: true } } : {}),
                  build: {
                    outDir: join(siteRoot, "node_modules/.vaporpress/worker"),
                    manifest: false,
                    emptyOutDir: true,
                    copyPublicDir: false,
                    rollupOptions: { input: { worker: workerEntry }, output: { entryFileNames: "[name].js", codeSplitting: false } },
                  },
                },
              }
            : {}),
        },
      };
    },
    resolveId(id) {
      if (id === appModule) return resolvedAppModule;
      return id === routesModule ? resolvedRoutesModule : undefined;
    },
    load(id) {
      if (id === resolvedAppModule) return appModuleCode(resolve(siteRoot, options.app), plugins, pluginContext, this.environment.config.consumer === "client" && this.environment.mode === "build" ? "client build" : "server or dev");
      return id === resolvedRoutesModule ? routesModuleCode(plugins) : undefined;
    },
    async buildStart() {
      if (this.environment.name !== "client" || this.environment.mode !== "build") return;
      const excluded = options.exclude ?? [];
      const isExcluded = (file: string): boolean => excluded.some((pattern) => matchesGlob(file, pattern));
      const pageFiles = globSync("**/*.{md,vue}", { cwd: pagesDir }).filter((file) => !isExcluded(file));
      const files = [...pageFiles.map((file) => join(pagesDir, file)), ...(await readExtraPages()).map((page) => page.file)];
      for (const file of files) this.emitFile({ type: "chunk", id: `${file}${leanQuery}`, preserveSignature: "exports-only" });
    },
    transform: {
      order: "post",
      handler(code, id) {
        const { file, query } = splitId(id);
        if (query !== leanQuery || !isPageFile(file)) return undefined;
        return { code: leanTemplates(code, slotComponents), map: null };
      },
    },
    configureServer(server) {
      const loadServerEntry = async () => {
        const entry: unknown = await runnerImport(server.environments["ssr"], serverEntry);
        if (!isServerEntry(entry)) throw new Error("The server entry does not export paths and render.");
        return entry;
      };
      const devPages = async (): Promise<readonly RenderedPage[]> => renderPages(await loadServerEntry());
      let devFiles: Promise<readonly PluginFile[]> | undefined;
      const readDevFiles = (): Promise<readonly PluginFile[]> => {
        devFiles ??= devPages().then(pluginFiles);
        return devFiles;
      };
      const worker = server.environments["worker"];
      server.watcher.on("all", () => {
        devFiles = undefined;
        if (worker === undefined || !isRunnableDevEnvironment(worker)) return;
        worker.moduleGraph.invalidateAll();
        worker.runner.clearCache();
      });
      return () => {
        if (hasRoutes) {
          server.middlewares.use((request, response, next) => {
            const answer = async (): Promise<Response | undefined> => {
              if (hasFiles) await readDevFiles();
              const entry: unknown = await runnerImport(worker, workerEntry);
              if (!isWorkerEntry(entry)) throw new Error("The worker entry does not export handle.");
              return entry.handle(await toRequest(request));
            };
            void answer()
              .then((result) => (result === undefined ? next() : sendResponse(result, response)))
              .catch(next);
          });
        }
        if (hasFiles) {
          server.middlewares.use((request, response, next) => {
            const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
            if (request.method !== "GET" && request.method !== "HEAD") return next();
            void readDevFiles().then((files) => {
              const file = files.find((candidate) => candidate.path === pathname);
              if (file === undefined) return next();
              const type = fileTypes[extname(pathname)];
              if (type !== undefined) response.setHeader("Content-Type", type);
              response.end(request.method === "HEAD" ? undefined : file.content);
            }, next);
          });
        }
        server.middlewares.use((request, response, next) => {
          const url = new URL(request.url ?? "/", "http://localhost");
          if (request.method !== "GET" || options.search !== true || (url.pathname !== devSearchIndexUrl && url.pathname !== devPageUrl)) return next();
          const answer = async (): Promise<{ readonly type: string; readonly body: string }> => {
            if (url.pathname === devPageUrl) return { type: "text/html", body: (await (await loadServerEntry()).render(url.searchParams.get("url") ?? "/")).html };
            return { type: "application/json", body: searchIndexJson(await devPages()) };
          };
          void answer().then(({ type, body }) => {
            response.setHeader("Content-Type", type);
            response.end(body);
          }, next);
        });
        server.middlewares.use((request, response, next) => {
          const accept = request.headers.accept ?? "";
          if (request.method !== "GET" || !accept.includes("text/html")) return next();
          void server.transformIndexHtml(request.url ?? "/", devDocument(options)).then((html) => {
            response.setHeader("Content-Type", "text/html");
            response.end(html);
          }, next);
        });
      };
    },
    async buildApp(builder: ViteBuilder) {
      const { client, ssr } = builder.environments;
      if (client === undefined || ssr === undefined) throw new Error("The site needs the client and the ssr environments of Vite.");
      const outDir = resolve(siteRoot, client.config.build.outDir);
      await builder.build(client);
      await builder.build(ssr);
      const pages = await prerender({
        root: siteRoot,
        outDir,
        serverEntry: join(resolve(siteRoot, ssr.config.build.outDir), "server.js"),
        routeFiles,
        options,
        clientEntryName,
        search: options.search === true,
        assetsDir: client.config.build.assetsDir,
      });
      await writePluginFiles(outDir, await pluginFiles(pages));
      const worker = builder.environments["worker"];
      if (worker !== undefined) {
        await builder.build(worker);
        await writeFile(join(resolve(siteRoot, worker.config.build.outDir), "routes.json"), JSON.stringify(pluginRoutes(plugins).map((route) => route.path)));
      }
      await options.afterBuild?.(outDir);
    },
  };

  return [
    markdown,
    vueRouter({
      root: siteRoot,
      routesFolder: [{ src: pagesDir }],
      exclude: (options.exclude ?? []).map((glob) => join(pagesDir, glob)),
      extensions: [".vue", ".md"],
      dts: false,
      async beforeWriteFiles(rootRoute) {
        for (const page of await readExtraPages()) rootRoute.insert(page.path.replace(/^\//, ""), page.file);
      },
      extendRoute(route) {
        const component = route.components.get("default");
        if (component !== undefined) routeFiles.set(route.fullPath, relative(siteRoot, component));
      },
    }),
    vue({ ...options.vue, include: [/\.vue$/, /\.md$/], features: { ...options.vue?.features, vapor: true } }),
    dataPlugin(),
    ...(options.images === false ? [] : [imagePlugin(siteRoot, options.images)]),
    routerWithoutGlobalComponents(),
    core,
    ...plugins.map((plugin) => plugin.vite),
  ];
};

/** The Vite plugins of a site: Markdown pages, Vue in Vapor mode, routes from files, the dev server, the static build and the worker routes of the plugins. */
export const vaporpress = createVaporpress([]);
