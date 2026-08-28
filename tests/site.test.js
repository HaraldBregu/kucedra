import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, "dist");

async function walk(directory, predicate = () => true) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(entryPath, predicate)));
    else if (entry.isFile() && predicate(entryPath)) files.push(entryPath);
  }
  return files;
}

function count(source, pattern) {
  return [...source.matchAll(pattern)].length;
}

function attributes(source) {
  return Object.fromEntries(
    [...source.matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/g)].map((match) => [match[1].toLowerCase(), match[3]]),
  );
}

test("expected routes exist", async () => {
  const expected = [
    "index.html",
    "research/index.html",
    "company/index.html",
    "journal/index.html",
    "contact/index.html",
    "404.html",
  ];
  for (const route of expected) await assert.doesNotReject(fs.access(path.join(DIST, route)));
});

test("each document has semantic and SEO basics", async () => {
  const documents = await walk(DIST, (filePath) => filePath.endsWith(".html"));
  for (const document of documents) {
    const source = await fs.readFile(document, "utf8");
    assert.equal(count(source, /<h1\b/gi), 1, `${document}: h1 count`);
    assert.equal(count(source, /<title\b/gi), 1, `${document}: title count`);
    assert.equal(count(source, /<meta\b[^>]*name=["']description["'][^>]*content=["'][^"']+["']/gi), 1, `${document}: description`);
    assert.equal(count(source, /<link\b[^>]*rel=["']canonical["'][^>]*href=["'][^"']+["']/gi), 1, `${document}: canonical`);
    assert.equal(count(source, /\bid=["']page-shell["']/gi), 1, `${document}: page shell`);
    const ids = [...source.matchAll(/\bid\s*=\s*(["'])(.*?)\1/gi)].map((match) => match[2]);
    assert.equal(ids.length, new Set(ids).size, `${document}: duplicate ids`);
  }
});

test("homepage is a single Kucedra hero", async () => {
  const source = await fs.readFile(path.join(DIST, "index.html"), "utf8");
  assert.equal(count(source, /<section\b/gi), 1, "homepage section count");
  assert.match(source, /<section\b[^>]*class=["'][^"']*home-hero/gi);
  assert.match(source, /Kucedra/i);
  assert.match(source, /environment-creature/);
  assert.match(source, /sea-hydra\.png/);
  assert.match(source, /data-creature-texture/);
  assert.doesNotMatch(source, /Asteron/i);
  assert.doesNotMatch(source, /<footer\b/i);
  assert.doesNotMatch(source, /<nav\b/i);
});

test("top branding is a compact icon without a visible name", async () => {
  for (const relative of ["index.html", "research/index.html"]) {
    const source = await fs.readFile(path.join(DIST, relative), "utf8");
    const mark = source.match(/<a\b[^>]*class=["'][^"']*\bbrand-mark\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/i);
    assert.ok(mark, `${relative}: brand mark`);
    assert.match(mark[1], /<svg\b/i, `${relative}: vector logo`);
    assert.equal(mark[1].replace(/<[^>]+>/g, "").trim(), "", `${relative}: visible brand name`);
  }
});

test("contact form controls are labelled", async () => {
  const source = await fs.readFile(path.join(DIST, "contact", "index.html"), "utf8");
  const labelTargets = new Set(
    [...source.matchAll(/<label\b([^>]*)>/gi)].map((match) => attributes(match[1]).for).filter(Boolean),
  );
  const controls = [...source.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)]
    .map((match) => ({ tag: match[1], values: attributes(match[2]) }))
    .filter(({ values }) => values.type !== "hidden");
  assert.ok(controls.length > 0);
  for (const { tag, values } of controls) {
    assert.ok(values["aria-label"] || labelTargets.has(values.id), `${tag}#${values.id || "unknown"} is not labelled`);
  }
});

test("generated support files exist", async () => {
  for (const relative of ["sitemap.xml", "robots.txt", "static/images/og-kucedra.png", ".nojekyll"]) {
    await assert.doesNotReject(fs.access(path.join(DIST, relative)));
  }
});

test("initial transfer budget is bounded", async () => {
  const files = [
    "index.html",
    "static/css/styles.css",
    "static/css/prose.css",
    "static/js/main.js",
    "static/js/navigation.js",
    "static/js/night-water.js",
    "static/js/contact.js",
    "static/js/vendor/htmx.min.js",
  ];
  let total = 0;
  for (const relative of files) total += (await fs.stat(path.join(DIST, relative))).size;
  assert.ok(total < 600_000, `uncompressed core payload is ${total} bytes`);
});
