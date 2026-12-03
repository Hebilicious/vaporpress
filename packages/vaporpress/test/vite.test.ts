import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultPlugins, vaporpress } from "vaporpress/vite";

test("turns on the acidcat and site-files plugins, and turns off only a default plugin, by its name", () => {
  assert.deepEqual(defaultPlugins.map((plugin) => plugin.name), ["acidcat", "site-files"]);
  for (const plugin of defaultPlugins) assert.doesNotThrow(() => vaporpress({ app: "src/app.ts", disablePlugins: [plugin.name] }));
  assert.throws(() => vaporpress({ app: "src/app.ts", disablePlugins: ["no-such-plugin"] }), /disablePlugins names no default plugin: no-such-plugin/);
});
