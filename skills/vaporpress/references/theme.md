# A dark and a light theme for a vaporpress site

vaporpress has no theme option. The site owns its colors, its layout and its scripts. This recipe gives a site a dark and a light theme with three parts:

- **The colors** come from [cssforge](https://github.com/Hebilicious/cssforge). It writes each color token once, as `light-dark(<light>, <dark>)`. The browser picks the value from the `color-scheme` of the element.
- **One inline script** in the head of each page reads the choice of the reader, sets it on `<html>` before the first paint, and makes the toggle work. It runs before hydration, so the toggle works at once.
- **The toggle** is a plain button in the layout, with no Vue state and no `@click`. CSS shows its icon and its label.

With no choice, the site follows the setting of the system. A choice stays in `localStorage`, and the other open tabs follow it.

## 1. Install

```sh
pnpm add -D @hebilicious/cssforge-unplugin @hebilicious/cssforge
```

Add the plugin and its stylesheet as [Design tokens](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#design-tokens) in the README of `vaporpress` tells. `@hebilicious/cssforge` gives `defineConfig` and the types to `cssforge.config.ts`. Add `cssforge.config.ts` to the `include` of `tsconfig.json`, and to the inputs of the build task when a task runner caches the build.

## 2. The colors

```ts
// cssforge.config.ts
import { defineConfig } from "@hebilicious/cssforge";

const scheme = (colors: { background: string; surface: string; text: string; muted: string; line: string; accent: string }) => ({
  value: { site: { value: colors, settings: { variantNameOnly: true } } },
});

export default defineConfig({
  colors: {
    palette: { value: {} },
    theme: {
      value: {
        light: scheme({ background: "#ffffff", surface: "#f6f8fa", text: "#1f2328", muted: "#59636e", line: "#d1d9e0", accent: "#4338ca" }),
        dark: scheme({ background: "#0d1117", surface: "#161b22", text: "#e6edf3", muted: "#9198a1", line: "#3d444d", accent: "#a5b4fc" }),
      },
      settings: {
        lightDark: {
          light: "light",
          dark: "dark",
          colorScheme: { light: '[data-theme="light"]', dark: '[data-theme="dark"]' },
        },
      },
    },
  },
});
```

cssforge writes this CSS:

```css
:root {
  color-scheme: light dark;
  --background: light-dark(#ffffff, #0d1117);
  --text: light-dark(#1f2328, #e6edf3);
  /* … one line for each color */
}
[data-theme="light"] { color-scheme: light; }
[data-theme="dark"] { color-scheme: dark; }
```

- `variantNameOnly: true` gives short names, such as `--background`. Without it, the names are `--theme-site-background`.
- Both themes must give the same colors. cssforge refuses a color that only one theme gives.
- cssforge `0.12.0` fails with `InvalidConfig Cannot read properties of undefined (reading 'settings')` when `colors` has no `palette`. Keep `palette: { value: {} }`, or put the base colors in the palette and refer to them from the themes.
- Check the contrast of each color in both themes. Lighthouse checks only the theme that it sees (see [Lighthouse](#6-lighthouse)).

In the stylesheet of the site, use only the tokens. Do not write `color-scheme: light`, `#fff` or another fixed color: it stays the same in the dark theme. Give a background to `body`, and to each element that the browser draws with its own colors, such as `<dialog>` and buttons:

```css
:root { color: var(--text); }
body { margin: 0; background: var(--background); }
a { color: var(--accent); }
pre { background: var(--surface); }
dialog, button { background: var(--background); color: var(--text); }
```

## 3. The inline script

```ts
// src/theme.ts
const key = "theme";
const root = document.documentElement;
const dark = matchMedia("(prefers-color-scheme: dark)");

const isTheme = (value: string | null) => value === "light" || value === "dark";

const read = () => {
  try {
    const value = localStorage.getItem(key);
    return isTheme(value) ? value : undefined;
  } catch {
    return undefined;
  }
};

const apply = (theme: string | undefined) => {
  if (theme === undefined) {
    root.removeAttribute("data-theme");
    root.style.removeProperty("color-scheme");
    return;
  }
  root.dataset["theme"] = theme;
  root.style.colorScheme = theme;
};

const toggle = () => {
  const current = root.dataset["theme"] ?? (dark.matches ? "dark" : "light");
  const next = current === "dark" ? "light" : "dark";
  apply(next);
  try {
    localStorage.setItem(key, next);
  } catch {}
};

apply(read());

document.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("[data-theme-toggle]") !== null) toggle();
});

addEventListener("storage", (event) => {
  if (event.key === key || event.key === null) apply(read());
});
```

Bundle it into the head of each page with `inlineScript`, next to the color-scheme meta element:

```ts
// vite.config.ts
import { inlineScript, vaporpress } from "vaporpress/vite";

const themeScript = await inlineScript(fileURLToPath(new URL("src/theme.ts", import.meta.url)));

// in the options of vaporpress:
headHtml: `<meta name="color-scheme" content="light dark">${themeScript}`,
```

- **Change only `<html>`.** The script runs before hydration. The first page hydrates from its lean chunk, which has no static HTML: Vue takes each static template from the DOM, and keeps a copy for the next render. So a change that the script makes inside `#app` comes back each time that the template renders again. `<html>` is outside the app.
- **Set `style.colorScheme` too.** In the dev server, the stylesheet loads after the inline script, so the `[data-theme]` rules do not apply at the first paint. The inline style gives the chosen theme from the first paint.
- **Read and write `localStorage` in `try`.** Some browsers throw when storage is blocked. Each page then loads in the theme of the system, and a click on the toggle changes the theme of the open page only.
- **Use one delegated listener on the document.** It works on the button of the server before hydration, and on the same button after hydration, with no second listener.
- The `<meta name="color-scheme">` element tells the browser the schemes before the stylesheet loads. So the scroll bars and the default background follow the system from the first paint.

## 4. The toggle

Put a plain button in the layout. Give it `data-theme-toggle`, and a label for each state:

```vue
<button class="theme-toggle" type="button" data-theme-toggle>
  <span class="to-dark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg><span class="visually-hidden">Dark theme</span></span>
  <span class="to-light"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg><span class="visually-hidden">Light theme</span></span>
</button>
```

The button makes the header wider. When the header wraps its links over several lines, its height depends on the width of the text. A web font with `font-display: swap` then changes the height when it loads, and the page moves: the Lighthouse audit `cumulative-layout-shift` fails on a machine whose fallback font is wider, such as DejaVu Sans on Ubuntu. Keep the links on one line that scrolls (`white-space: nowrap; overflow-x: auto`), and on a narrow screen give them a row of their own (`flex-basis: 100%`). To check, set `font-family` on `<html>` to each fallback font and compare the height of the header.

Do not give the button a Vue `@click` or a ref of the theme. After hydration, the Vue handler and the listener of the inline script both run on each click: the theme changes twice, and it stays the same.

CSS gives the icons their size and their stroke, and shows the icon and the label of the theme that a click gives. The `@media` rule covers the reader with no choice:

```css
.theme-toggle svg { width: 1.25rem; height: 1.25rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.theme-toggle .to-light, [data-theme="dark"] .theme-toggle .to-dark { display: none; }
[data-theme="dark"] .theme-toggle .to-light { display: inline-flex; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .theme-toggle .to-dark { display: none; }
  :root:not([data-theme="light"]) .theme-toggle .to-light { display: inline-flex; }
}
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
```

## 5. Check in a browser

Check the built site with Playwright. `colorScheme` of a browser context sets the system setting, and an init script sets the choice:

```ts
const context = await browser.newContext({ colorScheme: "dark" });
await context.addInitScript(() => localStorage.setItem("theme", "light"));
const page = await context.newPage();
await page.goto(`${origin}/guide/`);
const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
```

Check these cases:

| System | Choice | Background |
| --- | --- | --- |
| light | none | light |
| light | light | light |
| light | dark | dark |
| dark | none | dark |
| dark | light | light |
| dark | dark | dark |

Then check the toggle:

- Before hydration: block the scripts of the app with `page.route(/\/assets\/.+\.js$/, (route) => route.abort())`, click the toggle once, and check that the theme changed.
- After hydration: wait for `#app[data-v-app]`, click the toggle twice, and check that each click changed the theme. A second listener, such as a Vue `@click`, makes this check fail.

## 6. Lighthouse

Lighthouse does not emulate a color scheme, and the accessibility audit checks the contrast of the theme that it sees. In the script of [lighthouse.md](lighthouse.md), run each page once in each theme, with a new browser for each. The Blink setting `preferredColorScheme` gives the system setting: `0` for dark, `1` for light.

```ts
const schemes = { light: 1, dark: 0 } as const;

for (const [scheme, setting] of Object.entries(schemes)) {
  const browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`, `--blink-settings=preferredColorScheme=${setting}`] });
  // … run Lighthouse on each page, and add the scheme to each line of the log
  await browser.close();
}
```

The setting has no effect on a Playwright page, because Playwright emulates `light` by default. Lighthouse opens its own page, so the setting applies. The first run in each new browser can score some points lower on performance. The median of several runs does not change.

## Limits

- **Vite lowers `light-dark()`.** For its default build target, Lightning CSS writes each `light-dark()` as two variables, `--lightningcss-light` and `--lightningcss-dark`, and sets them in the `color-scheme` rules of `:root`, of `[data-theme]` and of `@media (prefers-color-scheme: dark)`. The colors switch with `data-theme`, but not with `style.colorScheme` alone. The script sets both. The dev server keeps `light-dark()` as it is.
- `light-dark()` takes colors, and images only in browsers from September 2026 (Baseline Newly Available). For older browsers, give an image or a shadow with a different shape in each theme a rule under `[data-theme="dark"]` and under `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) … }`.
- The `media` attribute of a `<source>` in `<picture>` reads the system setting, not `data-theme`.
- An SVG in `<img>` cannot read the tokens of the site. Put the SVG inline, and use the tokens or `currentColor` in it.
- With `defaultColor: 'light-dark()'`, Shiki gives the colors of both themes in one token. It gives `font-style` and `font-weight` only as the variables `--shiki-light-*` and `--shiki-dark-*`, so the site must write a rule for them.
- The social cards of `site-files` keep fixed colors. sharp renders `light-dark()` as black.
- `<meta name="theme-color">` does not follow `data-theme`. To change it, the inline script must update it, and the element must come from `headHtml`, not from `head(page)`, which replaces it after each page change.
