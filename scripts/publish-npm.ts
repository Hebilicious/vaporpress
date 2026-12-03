import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { npmPackages, pack, root } from "./npm-packages.ts";

const { values } = parseArgs({ options: { "dry-run": { type: "boolean", default: false }, version: { type: "string" } } });

const npmSucceeds = (args: readonly string[]) => {
  try {
    return execFileSync("npm", args, { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return undefined;
  }
};

// npm accepts a trusted publisher only for a package that exists.
const missing = npmPackages.filter((npmPackage) => npmSucceeds(["view", npmPackage.name, "name"]) === undefined);
if (missing.length > 0) {
  console.error(
    [
      "These packages are not on npm, so they have no trusted publisher. Nothing was published.",
      ...missing.map((npmPackage) => `  ${npmPackage.name}`),
      "Reserve each name and add its trusted publisher, as .agents/skills/npm-release tells. Then run this workflow again.",
    ].join("\n"),
  );
  process.exit(1);
}

const destination = path.join(root, ".out", "npm-publish");
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });

const packed = npmPackages.map((npmPackage) => pack(npmPackage, destination));

const wrong = packed.filter((p) => values.version !== undefined && p.version !== values.version);
if (wrong.length > 0) {
  console.error(wrong.map((p) => `${p.name} has version ${p.version}, not ${values.version}.`).join("\n"));
  process.exit(1);
}

for (const { name, version, tarball } of packed) {
  if (npmSucceeds(["view", `${name}@${version}`, "version"]) === version) {
    console.log(`${name}@${version} is on npm already.`);
    continue;
  }
  const args = ["publish", tarball, "--access", "public", ...(version.includes("-") ? ["--tag", "next"] : []), ...(values["dry-run"] ? ["--dry-run"] : [])];
  execFileSync("npm", args, { stdio: "inherit" });
}
