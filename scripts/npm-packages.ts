import { execFileSync } from "node:child_process";
import path from "node:path";

export const root = path.resolve(import.meta.dirname, "..");

type JsonObject = { readonly [key: string]: unknown };

const isJsonObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value);

export function parseObject(text: string, what: string): JsonObject {
  const value: unknown = JSON.parse(text);
  if (!isJsonObject(value)) throw new Error(`${what} is not a JSON object.`);
  return value;
}

export function stringMember(object: JsonObject, key: string, what: string): string {
  const value = object[key];
  if (typeof value !== "string") throw new Error(`${what}: "${key}" is not a string.`);
  return value;
}

export function stringRecord(object: JsonObject, key: string, what: string): Record<string, string> {
  const value = object[key] ?? {};
  if (!isJsonObject(value)) throw new Error(`${what}: "${key}" is not an object.`);
  const record: Record<string, string> = {};
  for (const [name, member] of Object.entries(value)) {
    if (typeof member !== "string") throw new Error(`${what}: "${key}.${name}" is not a string.`);
    record[name] = member;
  }
  return record;
}

export const npmPackages = [
  { name: "@vaporpress/core", directory: "packages/core" },
  { name: "@vaporpress/acidcat", directory: "packages/acidcat" },
  { name: "vaporpress", directory: "packages/vaporpress" },
  { name: "@vaporpress/cloudflare", directory: "packages/cloudflare" },
] as const;

export type NpmPackage = (typeof npmPackages)[number];

export interface Packed {
  readonly name: string;
  readonly version: string;
  readonly tarball: string;
}

/** pnpm applies `publishConfig` and replaces the `workspace:` and `catalog:` versions. */
export const pack = (npmPackage: NpmPackage, destination: string): Packed => {
  const output = execFileSync("pnpm", ["pack", "--json", "--pack-destination", destination], { cwd: path.join(root, npmPackage.directory), encoding: "utf-8" });
  const what = `The output of pnpm pack for ${npmPackage.name}`;
  const packed = parseObject(output, what);
  return {
    name: stringMember(packed, "name", what),
    version: stringMember(packed, "version", what),
    tarball: path.resolve(destination, path.basename(stringMember(packed, "filename", what))),
  };
};
