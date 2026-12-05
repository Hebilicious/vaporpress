import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readmePages } from "./src/readme-pages.ts";

const repository = fileURLToPath(new URL("..", import.meta.url));
const github = "https://github.com/Hebilicious/vaporpress/blob/main/";

export const readmes = readmePages.map((page) => ({ ...page, file: resolve(repository, page.source) }));

const plainText = (markdown: string) => markdown.replaceAll(/\[([^\]]*)\]\([^)]*\)/g, "$1").replaceAll("`", "");

const firstSentence = (source: string) => {
  const paragraph = source.split(/\n\s*\n/).find((block) => block.trim() !== "" && !block.startsWith("#")) ?? "";
  const sentence = plainText(paragraph.replaceAll("\n", " ")).trim().split(/(?<=\.)\s/)[0] ?? "";
  return sentence.replace(/:$/, ".");
};

const linkTarget = (target: string, file: string) => {
  if (/^([a-z]+:|\/|#)/.test(target)) return target;
  const [path = "", hash] = target.split("#");
  const absolute = resolve(dirname(file), path);
  const page = readmes.find((readme) => readme.file === absolute);
  const url = page === undefined ? `${github}${relative(repository, absolute)}` : page.path;
  return hash === undefined ? url : `${url}#${hash}`;
};

const rewriteLinks = (markdown: string, file: string) =>
  markdown.replaceAll(/(`{3,})[\s\S]*?\1|`[^`\n]*`|\]\(([^)\s]+)\)/g, (match: string, _fence: string | undefined, target: string | undefined) =>
    target === undefined ? match : `](${linkTarget(target, file)})`,
  );

const escapeHtml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// vaporpress 0.1.0 takes a <script> tag inside a fenced code block for a script block of the page, so these blocks become HTML.
const scriptFencesToHtml = (markdown: string) =>
  markdown.replaceAll(/^(`{3,})(\w*)[^\n]*\n([\s\S]*?)\n\1$/gm, (fence: string, _marks: string, language: string, code: string) =>
    code.includes("<script") ? `<pre v-pre><code class="language-${language}">${escapeHtml(code)}</code></pre>` : fence,
  );

export const transformReadme = (source: string, file: string) => {
  const readme = readmes.find((candidate) => candidate.file === file);
  if (readme === undefined) return source;
  const frontmatter = `---\ntitle: ${JSON.stringify(readme.title)}\ndescription: ${JSON.stringify(firstSentence(source))}\n---\n\n`;
  return frontmatter + scriptFencesToHtml(rewriteLinks(source, file));
};
