import type { PluginOption } from "vite";
import type { HeadTag, PageData } from "./page.ts";

/** A page that the site renders, as the build and the dev server give it to the plugins. */
export interface RenderedPage {
  /** The URL of the page, such as `/guide/`. */
  readonly url: string;
  readonly page: PageData;
  /** The HTML of the page. In the build, it is the document after `transformHtml` of the site. In dev, it is the HTML that the layout renders, without the head. */
  readonly html: string;
  /** The title and the elements of the head that change with the page, as HTML. */
  readonly head: string;
  /** The text of the content that the page marks with `data-search`, as the search indexes it. */
  readonly text: string;
  /** The content of the Markdown file that the option `pageMarkdownFiles` of `vaporpress` or a virtual page gives for the page. */
  readonly markdown?: string;
}

export interface PluginContext {
  /** The public URL of the site, from the option `site` of `vaporpress`, such as `https://docs.example.com`. */
  readonly site: string | undefined;
}

export interface PluginPagesContext extends PluginContext {
  /** The folder of the site. */
  readonly root: string;
}

export type VirtualPageData = Omit<PageData, "path" | "frontmatter" | "headings"> & Partial<Pick<PageData, "frontmatter" | "headings">>;

export interface FilePage {
  /** The path of the route, such as `/spec/catalog`. */
  readonly path: string;
  /** The absolute path of the `.md` or `.vue` file of the page. */
  readonly file: string;
  /** Markdown for `pageMarkdown`, in place of the Markdown converted from the rendered HTML. */
  readonly markdown?: string;
}

export interface VirtualMarkdownPage {
  /** The path of the route, such as `/reference/mount`. */
  readonly path: string;
  /** Markdown source compiled as a Markdown page, with no file on disk. */
  readonly markdown: string;
  /** Absolute paths of files that the page depends on, so the dev server reloads when one changes. */
  readonly watch?: readonly string[];
}

export interface VirtualComponentPage {
  /** The path of the route, such as `/reference/mount`. */
  readonly path: string;
  /** The Vapor component module of the page: an absolute path, a path relative to the root of the site, or a package specifier. */
  readonly component: string;
  /** JSON-serializable props passed to the component. */
  readonly props?: Readonly<Record<string, unknown>>;
  /** Page data returned by `usePage()`. */
  readonly page: VirtualPageData;
  /** Markdown for `pageMarkdown`, in place of the Markdown converted from the rendered HTML. */
  readonly markdown?: string;
  /** Absolute paths of files that the page depends on, so the dev server reloads when one changes. */
  readonly watch?: readonly string[];
}

export type ExtraPage = FilePage | VirtualMarkdownPage | VirtualComponentPage;

export interface PluginFilesContext extends PluginContext {
  /** The folder of the site. */
  readonly root: string;
  readonly pages: readonly RenderedPage[];
  /** The `llms` sections of the plugins, in the order of the plugins. */
  readonly llms: readonly string[];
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
export type PluginHead = (page: PageData, tags: readonly HeadTag[], context: PluginContext) => readonly HeadTag[];

/** Answers a request of a worker route. `undefined` gives the request to the next route that matches. */
export type RouteHandler = (request: Request, context: RouteContext) => Response | undefined | Promise<Response | undefined>;

export interface VaporpressPlugin {
  /** The name of the plugin. `disablePlugins` turns a default plugin off with it. */
  readonly name: string;
  /** A module whose default export runs in the page before `enhance` of the site, as `enhance` of `defineSite` does. */
  readonly enhance?: string;
  /** A module whose default export is a `PluginHead` function. It runs on the server for each page, and the build writes its tags in the HTML of the page. The browser does not run it in the build, so a page change in the browser removes its tags. The dev server renders the pages in the browser, so there it runs in the browser. */
  readonly head?: string;
  /** Additional pages contributed by the plugin, as files or virtual Markdown or component pages. */
  readonly pages?: (context: PluginPagesContext) => readonly ExtraPage[] | Promise<readonly ExtraPage[]>;
  /** The routes of the `worker` environment. */
  readonly routes?: readonly WorkerRoute[];
  /** The files that the build writes next to the pages, and that the dev server serves. */
  readonly files?: (context: PluginFilesContext) => readonly PluginFile[] | Promise<readonly PluginFile[]>;
  /** A Markdown section that `llms.txt` of the site adds after the lists of the pages, such as `## For agents` with links. */
  readonly llms?: string;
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

const imports = (name: string, modules: readonly string[], checked: boolean): string[] => [
  ...modules.map((module, index) => `import ${name}${index} from ${JSON.stringify(module)};`),
  `const ${name}s = [${modules.map((_, index) => `${name}${index}`).join(", ")}];`,
  ...(checked ? [`if (${name}s.some((${name}) => typeof ${name} !== "function")) throw new Error("The ${name} module of a plugin has no function as its default export.");`] : []),
];

export const appModuleCode = (app: string, plugins: readonly VaporpressPlugin[], context: PluginContext, environment: "client build" | "server or dev"): string => {
  const checked = environment === "server or dev";
  const enhancers = plugins.flatMap((plugin) => (plugin.enhance === undefined ? [] : [plugin.enhance]));
  const heads = checked ? plugins.flatMap((plugin) => (plugin.head === undefined ? [] : [plugin.head])) : [];
  if (enhancers.length === 0 && heads.length === 0) return `export { default } from ${JSON.stringify(app)};`;
  return [
    `import site from ${JSON.stringify(app)};`,
    ...(enhancers.length === 0 ? [] : imports("enhance", enhancers, checked)),
    ...(heads.length === 0 ? [] : [...imports("head", heads, checked), `const context = ${JSON.stringify(context)};`]),
    "export default {",
    "  ...site,",
    ...(enhancers.length === 0 ? [] : ["  enhance: async (context) => { for (const enhance of enhances) await enhance(context); await site?.enhance?.(context); },"]),
    ...(heads.length === 0 ? [] : ["  head: (page) => heads.reduce((tags, head) => [...tags, ...head(page, tags, context)], site?.head?.(page) ?? []),"]),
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
