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
    "it/index.html",
    "it/research/index.html",
    "it/company/index.html",
    "it/journal/index.html",
    "it/contact/index.html",
    "it/404.html",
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
  assert.match(source, /We build cool projects/i);
  assert.match(source, /around AI\./i);
  assert.match(source, /environment-creature/);
  assert.match(source, /sea-hydra\.png/);
  assert.match(source, /data-creature-texture/);
  assert.doesNotMatch(source, /Asteron/i);
  assert.doesNotMatch(source, /<footer\b/i);
  assert.doesNotMatch(source, /<nav\b/i);
});

test("homepage uses the ported WebGL ocean and external GLSL shaders", async () => {
  const [homepage, main, renderer, vertexShader, fragmentShader, styles] = await Promise.all([
    fs.readFile(path.join(DIST, "index.html"), "utf8"),
    fs.readFile(path.join(DIST, "static", "js", "main.js"), "utf8"),
    fs.readFile(path.join(DIST, "static", "js", "night-water.js"), "utf8"),
    fs.readFile(path.join(DIST, "static", "shaders", "night-water.vert.glsl"), "utf8"),
    fs.readFile(path.join(DIST, "static", "shaders", "night-water.frag.glsl"), "utf8"),
    fs.readFile(path.join(DIST, "static", "css", "styles.css"), "utf8"),
  ]);

  assert.match(homepage, /<canvas\b[^>]*data-night-water-canvas/);
  assert.match(homepage, /rel=["']modulepreload["'][^>]*static\/js\/main\.js/);
  assert.match(homepage, /WebGLRenderingContext[^<]*webgl-capable/);
  assert.match(main, /import\s*\{\s*mountNightWater\s*\}\s*from\s*["']\.\/night-water\.js["']/);
  assert.match(main, /mountNightWater\(\)/);

  assert.match(renderer, /getContext\(["']webgl["']/);
  assert.match(renderer, /createShader\(type\)/);
  assert.match(renderer, /gl\.VERTEX_SHADER/);
  assert.match(renderer, /gl\.FRAGMENT_SHADER/);
  assert.match(renderer, /gl\.compileShader\(shader\)/);
  assert.match(renderer, /gl\.linkProgram\(program\)/);
  assert.match(renderer, /fetch\(new URL\(["']night-water\.vert\.glsl["']/);
  assert.match(renderer, /fetch\(new URL\(["']night-water\.frag\.glsl["']/);
  assert.match(renderer, /gl\.uniform1f\(this\.locations\.waveTime/);
  assert.match(renderer, /screenToWaterHit\(clientX, clientY\)/);
  assert.match(renderer, /new Uint8Array\(\[0, 0, 0, 0\]\)/);
  assert.match(renderer, /scene\.start\(\);[\s\S]*creatureImagePromise\.then/);
  assert.match(renderer, /REDUCED_MOTION_WAVE_SPEED\s*=\s*0\.15/);
  assert.match(renderer, /AUTO_QUALITY_FPS_LOW\s*=\s*28/);
  assert.match(renderer, /gl\.drawArrays\(this\.gl\.TRIANGLES/);
  assert.match(renderer, /requestAnimationFrame\(this\.render\)/);

  assert.match(vertexShader, /attribute\s+vec2\s+position\s*;/);
  assert.match(vertexShader, /gl_Position\s*=/);
  assert.match(fragmentShader, /uniform\s+float\s+u_waveTime\s*;/);
  assert.match(fragmentShader, /uniform\s+vec4\s+u_ripples\[10\]\s*;/);
  assert.match(fragmentShader, /float\s+raymarchwater\s*\(/);
  assert.match(fragmentShader, /float\s+getwaves_base\s*\(/);
  assert.match(fragmentShader, /vec4\s+applyFilmGrain\s*\(/);
  assert.match(fragmentShader, /vec3\s+getNightSky\s*\(/);
  assert.match(fragmentShader, /vec3\s+getDaySky\s*\(/);
  assert.match(fragmentShader, /gl_FragColor\s*=/);

  assert.doesNotMatch(styles, /@keyframes\s+hydra-swell/);
  assert.doesNotMatch(styles, /animation:\s*hydra-swell/);
  assert.match(styles, /html\.webgl-capable\s+:is\([\s\S]*?\.environment-creature[\s\S]*?visibility:\s*hidden/);
  assert.doesNotMatch(styles, /\.night-water-canvas\s*\{[^}]*transition:\s*opacity/s);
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

test("footer language selector switches to the equivalent English or Italian page", async () => {
  const pairs = [
    ["company/index.html", "it/company/index.html"],
    ["contact/index.html", "it/contact/index.html"],
    ["journal/index.html", "it/journal/index.html"],
    ["research/index.html", "it/research/index.html"],
    ["journal/computation-energy-budget/index.html", "it/journal/computation-energy-budget/index.html"],
    ["journal/coordination-partial-knowledge/index.html", "it/journal/coordination-partial-knowledge/index.html"],
    ["journal/delay-tolerant-telemetry/index.html", "it/journal/delay-tolerant-telemetry/index.html"],
    ["journal/local-truth-disconnected-systems/index.html", "it/journal/local-truth-disconnected-systems/index.html"],
    ["journal/networks-that-expect-failure/index.html", "it/journal/networks-that-expect-failure/index.html"],
    ["404.html", "it/404.html"],
  ];

  for (const [englishPath, italianPath] of pairs) {
    const routeFor = (relative) => relative.endsWith("404.html")
      ? `/${relative}`
      : `/${relative.replace(/index\.html$/, "")}`;
    const englishHref = routeFor(englishPath);
    const italianHref = routeFor(italianPath);
    const documents = [
      { relative: englishPath, language: "en", currentHref: englishHref },
      { relative: italianPath, language: "it", currentHref: italianHref },
    ];

    for (const { relative, language, currentHref } of documents) {
      const source = await fs.readFile(path.join(DIST, relative), "utf8");
      assert.match(source, new RegExp(`<html\\s+lang=["']${language}["']`), `${relative}: document language`);
      const selector = source.match(/<details\b[^>]*class=["'][^"']*\blanguage-selector\b[^"']*["'][^>]*>([\s\S]*?)<\/details>/i);
      assert.ok(selector, `${relative}: language selector`);
      const links = [...selector[1].matchAll(/<a\b([^>]*)>/gi)].map((match) => attributes(match[1]));
      assert.equal(links.length, 2, `${relative}: language option count`);
      assert.deepEqual(links.map((link) => link.hreflang), ["en", "it"], `${relative}: language codes`);
      assert.ok(links.every((link) => link["hx-boost"] === "false"), `${relative}: locale changes use full navigation`);
      assert.equal(links.filter((link) => link["aria-current"] === "page").length, 1, `${relative}: current language`);
      assert.equal(links.find((link) => link["aria-current"] === "page")?.href, currentHref, `${relative}: current route`);
      assert.ok(links.some((link) => link.href === englishHref), `${relative}: equivalent English route`);
      assert.ok(links.some((link) => link.href === italianHref), `${relative}: equivalent Italian route`);
    }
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
