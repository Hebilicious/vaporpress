import type { PluginOption } from "vite";
import type { HeadTag, PageData } from "./page.ts";

/** A page that the site renders, as the build and the dev server give it to the plugins. */
export interface RenderedPage {
  /** The URL of the page, such as `/guide/`. */
  readonly url: string;
  readonly page: PageData;
  /** The HTML that the layout renders for the page, without the head. */
  readonly html: string;
  /** The title and the elements of the head that change with the page, as HTML. */
  readonly head: string;
  /** The text of the content that the page marks with `data-search`, as the search indexes it. */
  readonly text: string;
}

export interface PluginFilesContext {
  /** The folder of the site. */
  readonly root: string;
  readonly pages: readonly RenderedPage[];
}

export interface PluginFile {
  /** The URL of the file, such as `/llms.txt`. */
  readonly path: string;
  readonly content: string | Uint8Array;
}

export interface WorkerRoute {
  /** The pathname pattern of the route, in the syntax of `URLPattern`, such as `/api/:name`. */
  readonly path: string;
  /** The module whose default export is a `RouteHandler`. A path or a package specifier that Vite resolves from the root of the site. */
  readonly module: string;
}

export interface RouteContext {
  /** The named groups of the pathname that matched the route. */
  readonly params: Readonly<Record<string, string | undefined>>;
  /** The bindings of the platform, such as the `env` of a Cloudflare Worker. The adapter of the platform gives them. In dev, it is `undefined`. */
  readonly env: unknown;
  /** The execution context of the platform, such as the `ctx` of a Cloudflare Worker, with `waitUntil`. In dev, it is `undefined`. */
  readonly ctx: unknown;
}

/** The default export of the `head` module of a plugin. `tags` are the elements that the site and the plugins before it give for the page. The function returns the elements to add. */
export type PluginHead = (page: PageData, tags: readonly HeadTag[]) => readonly HeadTag[];

/** Answers a request of a worker route. `undefined` gives the request to the next route that matches. */
export type RouteHandler = (request: Request, context: RouteContext) => Response | undefined | Promise<Response | undefined>;

export interface VaporpressPlugin {
  /** The name of the plugin. `disablePlugins` turns a default plugin off with it. */
  readonly name: string;
  /** A module whose default export runs in the page before `enhance` of the site, as `enhance` of `defineSite` does. */
  readonly enhance?: string;
  /** A module whose default export is a `PluginHead` function. It runs on the server for each page, and in the browser after each page change. */
  readonly head?: string;
  /** The routes of the `worker` environment. */
  readonly routes?: readonly WorkerRoute[];
  /** The files that the build writes next to the pages, and that the dev server serves. */
  readonly files?: (context: PluginFilesContext) => readonly PluginFile[] | Promise<readonly PluginFile[]>;
  readonly vite?: PluginOption;
}

export const definePlugin = (plugin: VaporpressPlugin): VaporpressPlugin => plugin;

export const selectPlugins = (defaults: readonly VaporpressPlugin[], plugins: readonly VaporpressPlugin[], disabled: readonly string[]): readonly VaporpressPlugin[] => {
  const unknown = disabled.filter((name) => !defaults.some((plugin) => plugin.name === name));
  if (unknown.length > 0) throw new Error(`disablePlugins names no default plugin: ${unknown.join(", ")}.`);
  const selected = [...defaults.filter((plugin) => !disabled.includes(plugin.name) && !plugins.some((own) => own.name === plugin.name)), ...plugins];
  const names = selected.map((plugin) => plugin.name);
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice !== undefined) throw new Error(`Two plugins have the name ${twice}.`);
  return selected;
};

const imports = (name: string, modules: readonly string[]): string[] => [
  ...modules.map((module, index) => `import ${name}${index} from ${JSON.stringify(module)};`),
  `const ${name}s = [${modules.map((_, index) => `${name}${index}`).join(", ")}];`,
  `if (${name}s.some((${name}) => typeof ${name} !== "function")) throw new Error("The ${name} module of a plugin has no function as its default export.");`,
];

export const appModuleCode = (app: string, plugins: readonly VaporpressPlugin[]): string => {
  const enhancers = plugins.flatMap((plugin) => (plugin.enhance === undefined ? [] : [plugin.enhance]));
  const heads = plugins.flatMap((plugin) => (plugin.head === undefined ? [] : [plugin.head]));
  if (enhancers.length === 0 && heads.length === 0) return `export { default } from ${JSON.stringify(app)};`;
  return [
    `import site from ${JSON.stringify(app)};`,
    ...imports("enhance", enhancers),
    ...imports("head", heads),
    "export default {",
    "  ...site,",
    "  enhance: async (context) => { for (const enhance of enhances) await enhance(context); await site?.enhance?.(context); },",
    "  head: (page) => heads.reduce((tags, head) => [...tags, ...head(page, tags)], site?.head?.(page) ?? []),",
    "};",
  ].join("\n");
};

export const pluginRoutes = (plugins: readonly VaporpressPlugin[]): readonly WorkerRoute[] => plugins.flatMap((plugin) => plugin.routes ?? []);

export const routesModuleCode = (plugins: readonly VaporpressPlugin[]): string => {
  const routes = pluginRoutes(plugins);
  return [
    ...routes.map((route, index) => `import handler${index} from ${JSON.stringify(route.module)};`),
    `export const routes = [${routes.map((route, index) => `{ path: ${JSON.stringify(route.path)}, handler: handler${index} }`).join(", ")}];`,
  ].join("\n");
};
