import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import sharp from "sharp";
import type { PageData } from "./page.ts";
import { cardHeight, cardWidth } from "./site-head.ts";

export interface CardInput {
  readonly page: PageData;
  /** The name of the site: the title of the homepage. */
  readonly name: string;
}

export interface PreparedFonts {
  readonly files: readonly string[];
  readonly hash: string;
}

export const escapeXml = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const digest = (...parts: readonly (string | Uint8Array)[]): string => {
  const hash = createHash("sha256");
  for (const part of parts) hash.update(part);
  return hash.digest("base64url").slice(0, 16);
};

const wrap = (text: string, width: number, lines: number): string[] => {
  const wrapped: string[] = [];
  for (const word of text.split(/\s+/).filter((part) => part !== "")) {
    const last = wrapped.at(-1);
    if (last !== undefined && last.length + word.length < width) wrapped[wrapped.length - 1] = `${last} ${word}`;
    else wrapped.push(word);
  }
  return wrapped.length > lines ? [...wrapped.slice(0, lines - 1), `${wrapped[lines - 1] ?? ""}…`] : wrapped;
};

const textLines = (lines: readonly string[], y: number, size: number): string =>
  lines.map((line, index) => `<tspan x="80" y="${y + index * size * 1.25}">${escapeXml(line)}</tspan>`).join("");

export const defaultCard = ({ page, name }: CardInput): string => {
  const heading = page.title === "" ? name : page.title;
  const showName = name !== "" && heading !== name;
  const title = wrap(heading, 28, 3);
  const description = wrap(page.description ?? "", 52, 3);
  const titleY = showName ? 230 : 190;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${cardWidth}" height="${cardHeight}" viewBox="0 0 ${cardWidth} ${cardHeight}">`,
    `<rect width="${cardWidth}" height="${cardHeight}" fill="#0f172a"/>`,
    `<g font-family="sans-serif" fill="#f8fafc">`,
    ...(showName ? [`<text font-size="32" fill="#94a3b8">${textLines([name], 110, 32)}</text>`] : []),
    `<text font-size="64" font-weight="bold">${textLines(title, titleY, 64)}</text>`,
    ...(description.length === 0 ? [] : [`<text font-size="32" fill="#cbd5e1">${textLines(description, titleY + title.length * 80 + 40, 32)}</text>`]),
    "</g></svg>",
  ].join("");
};

const signatureOf = (bytes: Uint8Array): string => (bytes.byteLength < 4 ? "" : String.fromCharCode(...bytes.subarray(0, 4)));

const sfntExtension = (bytes: Uint8Array): string | undefined => {
  const signature = signatureOf(bytes);
  if (signature === "OTTO") return ".otf";
  if (signature === "ttcf") return ".ttc";
  if (signature === "true" || signature === "\u0000\u0001\u0000\u0000") return ".ttf";
  return undefined;
};

const writeAtomic = async (file: string, content: Uint8Array): Promise<void> => {
  await mkdir(dirname(file), { recursive: true });
  const partial = `${file}.${randomUUID()}.tmp`;
  await writeFile(partial, content);
  await rename(partial, file);
};

export const prepareCardFonts = async (fonts: readonly (string | Uint8Array)[], root: string, cacheDir: string): Promise<PreparedFonts> => {
  const fontsDir = join(cacheDir, "fonts");
  const prepared = await Promise.all(
    fonts.map(async (entry) => {
      let sourcePath: string | undefined;
      let bytes: Uint8Array;
      if (typeof entry === "string") {
        sourcePath = resolve(root, entry);
        bytes = await readFile(sourcePath);
      } else {
        bytes = entry;
      }
      const hash = digest(bytes);
      if (signatureOf(bytes) === "wOF2") {
        const cached = join(fontsDir, `${hash}.ttf`);
        if (!existsSync(cached)) {
          const { default: decompress } = await import("woff2-encoder/decompress");
          const sfnt = await decompress(bytes);
          if (sfntExtension(sfnt) === undefined) throw new Error(`site-files: ${sourcePath ?? "font buffer"} did not decompress to a TTF or OTF font.`);
          await writeAtomic(cached, sfnt);
        }
        return { file: cached, hash };
      }
      const extension = sfntExtension(bytes);
      if (extension === undefined) throw new Error(`site-files: ${sourcePath ?? "font buffer"} has an unsupported font format. Use a TTF, OTF or WOFF2 font.`);
      if (sourcePath !== undefined) return { file: sourcePath, hash };
      const cached = join(fontsDir, `${hash}${extension}`);
      if (!existsSync(cached)) await writeAtomic(cached, bytes);
      return { file: cached, hash };
    }),
  );
  return {
    files: prepared.map((item) => item.file),
    hash: digest(prepared.map((item) => item.hash).join(",")),
  };
};

export const renderCard = async (svg: string, cacheDir: string, fonts?: PreparedFonts): Promise<Uint8Array> => {
  const key = fonts === undefined ? digest(svg) : digest(svg, "\0", fonts.hash);
  const file = join(cacheDir, `${key}.png`);
  if (existsSync(file)) return readFile(file);
  let png: Uint8Array;
  if (fonts === undefined) {
    png = await sharp(Buffer.from(svg)).resize(cardWidth, cardHeight).png().toBuffer();
  } else {
    const { renderAsync } = await import("@resvg/resvg-js");
    const rendered = await renderAsync(svg, {
      fitTo: { mode: "width", value: cardWidth },
      font: { loadSystemFonts: false, fontFiles: [...fonts.files] },
    });
    const raw = rendered.asPng();
    png = rendered.width === cardWidth && rendered.height === cardHeight ? raw : await sharp(raw).resize(cardWidth, cardHeight).png().toBuffer();
  }
  await writeAtomic(file, png);
  return png;
};
