import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { readSkill } from "@acid-cat/core-ts/node";
import type { SkillFiles, Skills } from "@acid-cat/core-ts";
import type { PluginFile } from "@vaporpress/core/vite";
import { parse } from "yaml";
import { z } from "zod";
import { skillArchivePath, skillsIndexPath } from "./app.ts";

export const readSkills = async (directory: string | URL): Promise<Skills> => {
  const root = typeof directory === "string" ? directory : fileURLToPath(directory);
  const names = (await readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, await readSkill(join(root, name))] as const)));
};

const bytes = (content: Uint8Array | string): Uint8Array => (typeof content === "string" ? new TextEncoder().encode(content) : content);

const Frontmatter = z.object({ description: z.string() });

const skillDescription = (name: string, files: SkillFiles): string => {
  const skill = files["SKILL.md"];
  if (skill === undefined) throw new Error(`The skill ${name} has no SKILL.md.`);
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(new TextDecoder().decode(bytes(skill)))?.[1];
  if (frontmatter === undefined) throw new Error(`The SKILL.md of the skill ${name} has no frontmatter.`);
  return Frontmatter.parse(parse(frontmatter)).description.trim();
};

export const skillDescriptions = (skills: Skills): Record<string, string> => Object.fromEntries(Object.entries(skills).map(([name, files]) => [name, skillDescription(name, files)]));

const block = 512;

const tarHeader = (name: string, size: number): Uint8Array => {
  const header = new Uint8Array(block);
  const field = (value: string, offset: number, length: number): void => header.set(new TextEncoder().encode(value).subarray(0, length), offset);
  const octal = (value: number, offset: number, length: number): void => field(`${value.toString(8).padStart(length - 1, "0")}\0`, offset, length);
  field(name, 0, 100);
  octal(0o644, 100, 8);
  octal(0, 108, 8);
  octal(0, 116, 8);
  octal(size, 124, 12);
  octal(0, 136, 12);
  field("        ", 148, 8);
  field("0", 156, 1);
  field("ustar\0", 257, 6);
  field("00", 263, 2);
  const checksum = header.reduce((total, byte) => total + byte, 0);
  field(`${checksum.toString(8).padStart(6, "0")}\0 `, 148, 8);
  return header;
};

const tar = (files: SkillFiles): Uint8Array => {
  const parts = Object.entries(files)
    .sort(([left], [right]) => (left < right ? -1 : 1))
    .flatMap(([name, content]) => {
      const data = bytes(content);
      return [tarHeader(name, data.length), data, new Uint8Array((block - (data.length % block)) % block)];
    });
  const archive = new Uint8Array(parts.reduce((total, part) => total + part.length, 0) + 2 * block);
  let offset = 0;
  for (const part of parts) {
    archive.set(part, offset);
    offset += part.length;
  }
  return archive;
};

export const agentSkillFiles = (skills: Skills, descriptions: Readonly<Record<string, string>>): PluginFile[] => {
  const archives = Object.entries(skills).map(([name, files]) => {
    const archive = new Uint8Array(gzipSync(tar(files)));
    return {
      file: { path: skillArchivePath(name), content: archive },
      entry: { name, type: "archive", description: descriptions[name] ?? "", url: skillArchivePath(name), digest: `sha256:${createHash("sha256").update(archive).digest("hex")}` },
    };
  });
  if (archives.length === 0) return [];
  const index = { $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json", skills: archives.map(({ entry }) => entry) };
  return [...archives.map(({ file }) => file), { path: skillsIndexPath, content: `${JSON.stringify(index, null, 2)}\n` }];
};
