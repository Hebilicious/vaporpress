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
