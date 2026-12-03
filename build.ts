// Build the static website into dist/.
//
// Copies site/ to dist/ (except TypeScript sources and templates) and renders
// README.md into dist/doc.html using site/doc.template.html. The browser
// TypeScript in site/ts is compiled separately by `tsc -p site` (see package.json).
//
//   npm install && npm run build

import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import markdownIt from "markdown-it";
import type { MarkdownIt, Token } from "markdown-it";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, "site");
const DIST = join(ROOT, "dist");

const SKIP = new Set(["ts", "tsconfig.json", "doc.template.html"]);

function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/ /g, "-")
    .replace(/[^\p{L}\p{N}_\-]/gu, "");
}

function makeRenderer(): MarkdownIt {
  const md = markdownIt("commonmark", { html: true }).enable("table");

  // Give headings stable ids, e.g. "2.3 Three tiers" -> "23-three-tiers".
  md.core.ruler.push("heading_ids", (state) => {
    const used = new Set<string>();
    state.tokens.forEach((token, i) => {
      if (token.type !== "heading_open") return;
      const base = slugify(state.tokens[i + 1].content);
      let id = base;
      for (let n = 1; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      token.attrSet("id", id);
    });
  });

  md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
    const token = tokens[idx];
    const href = String(token.attrGet("href") ?? "");
    if (href.startsWith("#ref-")) {
      token.attrSet("class", "cite");
    } else if (!href.startsWith("#")) {
      token.attrSet("target", "_blank");
      token.attrSet("rel", "noopener");
    }
    return self.renderToken(tokens, idx, options);
  };
  md.renderer.rules.table_open = () => '<div class="table-wrap"><table>\n';
  md.renderer.rules.table_close = () => "</table></div>\n";
  return md;
}

/** Parts (h1) as groups, numbered sections (h2) beneath them. */
function buildToc(md: MarkdownIt, tokens: Token[]): string {
  const entries: { tag: string; id: string; title: string }[] = [];
  tokens.forEach((token, i) => {
    if (token.type === "heading_open" && (token.tag === "h1" || token.tag === "h2")) {
      const title = (tokens[i + 1].children ?? [])
        .filter((c) => c.type === "text" || c.type === "code_inline")
        .map((c) => c.content)
        .join("");
      entries.push({ tag: token.tag, id: String(token.attrGet("id") ?? ""), title });
    }
  });

  const out = ["<ul>"];
  let groupOpen = false;
  for (const { tag, id, title } of entries.slice(1)) { // skip the document title
    const link = `<a href="#${id}">${md.utils.escapeHtml(title)}</a>`;
    if (tag === "h1") {
      if (groupOpen) out.push("</ul></li>");
      out.push(`<li class="toc-part">${link}<ul>`);
      groupOpen = true;
    } else {
      out.push(`<li>${link}</li>`);
    }
  }
  if (groupOpen) out.push("</ul></li>");
  out.push("</ul>");
  return out.join("");
}

function main(): void {
  rmSync(DIST, { recursive: true, force: true });
  cpSync(SRC, DIST, { recursive: true, filter: (path) => !SKIP.has(basename(path)) });

  const md = makeRenderer();
  const env = {};
  const tokens = md.parse(readFileSync(join(ROOT, "README.md"), "utf8"), env);
  const body = md.renderer.render(tokens, md.options, env);

  const template = readFileSync(join(SRC, "doc.template.html"), "utf8");
  const page = template.replace("{{TOC}}", () => buildToc(md, tokens)).replace("{{CONTENT}}", () => body);
  writeFileSync(join(DIST, "doc.html"), page);
  console.log("Built dist/");
}

main();
