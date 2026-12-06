import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { type Browser, chromium, type Page } from "playwright";
import { serveDist } from "../scripts/serve-dist.ts";

const backgrounds = { light: "rgb(255, 255, 255)", dark: "rgb(13, 17, 23)" } as const;
let browser: Browser | undefined;
let server: Awaited<ReturnType<typeof serveDist>> | undefined;

before(async () => {
  server = await serveDist();
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

const open = async (system: "light" | "dark", choice?: "light" | "dark") => {
  assert.ok(browser && server);
  const context = await browser.newContext({ colorScheme: system });
  if (choice !== undefined) await context.addInitScript((value) => localStorage.setItem("theme", value), choice);
  return { context, page: await context.newPage(), origin: server.origin };
};

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

for (const system of ["light", "dark"] as const) {
  for (const choice of [undefined, "light", "dark"] as const) {
    test(`a system ${system} theme with ${choice === undefined ? "no choice" : `a ${choice} choice`} gives the ${choice ?? system} background`, async () => {
      const { context, page, origin } = await open(system, choice);
      await page.goto(`${origin}/guide/`);
      assert.equal(await background(page), backgrounds[choice ?? system]);
      await context.close();
    });
  }
}

test("a click on the toggle before hydration changes the theme once", async () => {
  const { context, page, origin } = await open("light");
  await page.route(/\/assets\/.+\.js$/, (route) => route.abort());
  await page.goto(`${origin}/guide/`);
  assert.equal(await page.evaluate(() => document.querySelector("#app")?.hasAttribute("data-v-app")), false);
  await page.click("[data-theme-toggle]");
  assert.equal(await background(page), backgrounds.dark);
  assert.equal(await page.evaluate(() => localStorage.getItem("theme")), "dark");
  await context.close();
});

test("a click on the toggle after hydration changes the theme once", async () => {
  const { context, page, origin } = await open("dark");
  await page.goto(`${origin}/guide/`);
  await page.waitForFunction(() => document.querySelector("#app")?.hasAttribute("data-v-app") === true);
  await page.click("[data-theme-toggle]");
  assert.equal(await background(page), backgrounds.light);
  await page.click("[data-theme-toggle]");
  assert.equal(await background(page), backgrounds.dark);
  await context.close();
});
