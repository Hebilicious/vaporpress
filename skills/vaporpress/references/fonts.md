# Font subsets for a vaporpress site

A web font file holds every character of its script. The first view of a page draws only a few of them. This recipe splits each face into two files:

- a **core** file with the characters of most text: ASCII, the no-break space, dashes, quotes and the ellipsis;
- a **rest** file with the full face, for the other characters.

Two `@font-face` rules give the same family with `unicode-range`, so the browser loads the rest file only when a page has a character outside the core. Each page preloads the core file of each face that its first view draws. A face that the first view draws but that is not preloaded starts a chain of requests (HTML, then CSS, then font), which the Lighthouse audit "Network dependency tree" reports.

## 1. Install

```sh
pnpm add -D subset-font @types/subset-font @fontsource/inter
```

Use the `@fontsource/<family>` package of each family of the site. The recipe reads its files `@fontsource/<family>/files/<family>-latin-<weight>-normal.woff2`.

## 2. Write the files

`scripts/write-fonts.ts` writes the core file and the rest file of each face, and `fonts.css` with their rules, into `.fonts/`. Node.js 26 runs the TypeScript file as it is: `node scripts/write-fonts.ts`.

```ts
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";

const faces = [
  { family: "Inter", weight: 400 },
  { family: "Inter", weight: 700 },
] as const;

const core: ReadonlyArray<readonly [number, number]> = [
  [0x0020, 0x007e],
  [0x00a0, 0x00a0],
  [0x2013, 0x2014],
  [0x2018, 0x2019],
  [0x201c, 0x201d],
  [0x2026, 0x2026],
];

const hex = (codePoint: number) => codePoint.toString(16).toUpperCase().padStart(4, "0");
const range = (ranges: ReadonlyArray<readonly [number, number]>) => ranges.map(([first, last]) => `U+${hex(first)}-${hex(last)}`).join(", ");
const rest = core.reduce<Array<readonly [number, number]>>((gaps, [first, last], index) => {
  const start = index === 0 ? 0 : (core[index - 1]?.[1] ?? 0) + 1;
  if (first > start) gaps.push([start, first - 1]);
  if (index === core.length - 1) gaps.push([last + 1, 0x10ffff]);
  return gaps;
}, []);
const coreText = core.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, offset) => String.fromCodePoint(first + offset))).join("");

const slug = (face: (typeof faces)[number]) => face.family.toLowerCase().replaceAll(" ", "-");
const out = fileURLToPath(new URL("../.fonts/", import.meta.url));
await mkdir(out, { recursive: true });

const css = await Promise.all(
  faces.map(async (face) => {
    const source = fileURLToPath(import.meta.resolve(`@fontsource/${slug(face)}/files/${slug(face)}-latin-${face.weight}-normal.woff2`));
    const name = `${slug(face)}-${face.weight}`;
    await writeFile(`${out}${name}-core.woff2`, await subsetFont(await readFile(source), coreText, { targetFormat: "woff2" }));
    await copyFile(source, `${out}${name}-rest.woff2`);
    const rule = (part: string, unicodeRange: string) =>
      `@font-face { font-family: "${face.family}"; font-weight: ${face.weight}; font-display: swap; src: url("./${name}-${part}.woff2") format("woff2"); unicode-range: ${unicodeRange}; }\n`;
    return rule("core", range(core)) + rule("rest", range(rest));
  }),
);
await writeFile(`${out}fonts.css`, css.join(""));
```

- Change `faces` to the faces of the site, and `core` to the characters of most of its text.
- Add `.fonts/` to `.gitignore`. Run the script before `vite` and `vite build`: make it a task that the `dev` and `build` tasks depend on.

## 3. Load the rules

Import `fonts.css` from the stylesheet of the site, for example `src/site.css`, which `src/app.ts` imports:

```css
@import "../.fonts/fonts.css";
```

Vite copies each font file into `dist/assets/` with a hash in its name.

## 4. Preload the core files

`transformHtml` of `vaporpress()` gets `files`, the path of each file of the client build, such as `/assets/inter-400-core-BZ_1PaCG.woff2`. Add a preload link for each core face that the first view draws:

```ts
// vite.config.ts
import { basename } from "node:path";

const preloadedFonts = ["inter-400-core", "inter-700-core"];

const fontPreloads = (files: readonly string[]) =>
  preloadedFonts
    .map((stem) => {
      const href = files.find((file) => file.endsWith(".woff2") && basename(file).startsWith(`${stem}-`));
      if (href === undefined) throw new Error(`The build has no file for ${stem}.woff2.`);
      return `<link rel="preload" as="font" type="font/woff2" href="${href}" crossorigin>`;
    })
    .join("");

export default defineConfig({
  build: { assetsInlineLimit: 0 },
  plugins: vaporpress({
    // root, app, site, plugins …
    transformHtml: (html, _page, { files }) => html.replace("</head>", `${fontPreloads(files)}</head>`),
  }),
});
```

- `build.assetsInlineLimit: 0` keeps each font a file. By default, Vite inlines a file under 4 KiB into the CSS as a data URL, and the preload then finds no file.
- A preload link needs `crossorigin`, also for a font of the same origin. Without it, the browser fetches the font two times.
- Preload only the faces that the first view draws. A preload of a face that the page does not use wastes bandwidth, and Chromium warns in the console.
- When the homepage draws other faces than the docs pages, choose the list from `page.path` in `transformHtml`.

## Check

After `vite build`:

- `ls dist/assets/*.woff2` lists a core file and a rest file for each face.
- `grep -o '<link rel="preload" as="font"[^>]*>' dist/index.html` prints one link for each preloaded face.
- In the browser, the Network panel of a page with only ASCII text shows no request for a rest file.
