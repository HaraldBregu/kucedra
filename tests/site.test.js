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
    assert.equal(
      count(source, /<link\b[^>]*rel=["']icon["'][^>]*href=["'][^"']*static\/images\/favicon\.svg["'][^>]*>/gi),
      1,
      `${document}: favicon`,
    );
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
  assert.match(source, /We turn ambitious AI ideas into/i);
  assert.match(source, /useful experiments, products, and systems for the real world\./i);
  assert.doesNotMatch(source, /Independent systems \/ difficult environments/i);
  assert.doesNotMatch(source, /Kucedra turns ambitious AI ideas into useful experiments/i);
  assert.doesNotMatch(source, /class=["'][^"']*\bhero-(?:kicker|description)\b/i);
  assert.match(source, /environment-creature/);
  assert.match(source, /sea-hydra\.png/);
  assert.match(source, /data-creature-texture/);
  assert.doesNotMatch(source, /Asteron/i);
  assert.match(source, /<footer\b[^>]*class=["'][^"']*\bhome-footer\b/i);
  assert.match(source, /\bdata-theme-selector\b/);
  assert.match(source, /class=["'][^"']*\blanguage-selector\b/i);
  assert.match(source, /<nav\b[^>]*id=["']primary-nav["']/i);
  assert.doesNotMatch(source, /NIGHT SEA|CINEMATIC|SWELL \/ 02 M/i);
});

test("footers keep copyright on the left without duplicating it", async () => {
  for (const relative of ["index.html", "company/index.html", "it/index.html", "it/company/index.html"]) {
    const source = await fs.readFile(path.join(DIST, relative), "utf8");
    const footer = source.match(/<footer\b[^>]*class=["'][^"']*(?:\bhome-footer\b|\bsite-footer\b)[^"']*["'][^>]*>([\s\S]*?)<\/footer>/i);
    assert.ok(footer, `${relative}: footer`);
    assert.equal(count(footer[1], /class=["'][^"']*\bfooter-copyright\b/gi), 1, `${relative}: copyright count`);
    assert.match(footer[1], /class=["'][^"']*\bfooter-copyright\b[^"']*["'][^>]*>\s*© \d{4} Kucedra Inc\.\s*</i, `${relative}: copyright copy`);
    assert.ok(
      footer[1].indexOf("footer-copyright") < footer[1].indexOf("footer-preferences"),
      `${relative}: copyright precedes right-side preferences`,
    );
  }
});

test("footer spans the same full-width inset as the navigation", async () => {
  const styles = await fs.readFile(path.join(DIST, "static", "css", "styles.css"), "utf8");
  assert.match(styles, /\.site-header\s*\{[^}]*padding-inline:\s*var\(--side\)/s, "navigation inset");
  assert.match(styles, /\.site-footer\s*\{[^}]*width:\s*calc\(100% - \(2 \* var\(--side\)\)\)/s, "interior footer width");
  assert.match(styles, /\.home-footer\s*\{[^}]*width:\s*calc\(100% - \(2 \* var\(--side\)\)\)/s, "home footer width");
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
  assert.match(fragmentShader, /float\s+gaussian\s*\(/);
  assert.match(fragmentShader, /float\s+variance\s*=\s*mix\(0\.75,\s*0\.6,\s*u_night\)/);
  assert.match(fragmentShader, /float\s+grainIntensity\s*=\s*mix\(0\.4,\s*0\.065,\s*u_night\)/);
  assert.match(fragmentShader, /vec3\s+getNightSky\s*\(/);
  assert.match(fragmentShader, /const\s+vec2\s+STAR_LAYOUT_SEED\s*=\s*vec2\(37\.17,\s*83\.41\)/);
  assert.match(fragmentShader, /vec2\s+grid\s*=\s*vec2\(37\.0,\s*27\.0\)/);
  assert.match(styles, /radial-gradient\(circle at 6% 33%/);
  assert.match(fragmentShader, /vec3\s+getDaySky\s*\(/);
  assert.match(fragmentShader, /gl_FragColor\s*=/);

  assert.doesNotMatch(styles, /@keyframes\s+hydra-swell/);
  assert.doesNotMatch(styles, /animation:\s*hydra-swell/);
  assert.match(styles, /\.hero-copy\s*\{[^}]*align-items:\s*center;[^}]*justify-content:\s*center;/s, "centered hero container");
  assert.match(styles, /\.hero-copy h1\s*\{[^}]*text-align:\s*center;/s, "centered hero title");
  assert.match(styles, /html\.webgl-capable\s+:is\([\s\S]*?\.environment-creature[\s\S]*?visibility:\s*hidden/);
  assert.doesNotMatch(styles, /\.night-water-canvas\s*\{[^}]*transition:\s*opacity/s);
});

test("top branding is a prominent icon without a visible name", async () => {
  for (const relative of ["index.html", "research/index.html"]) {
    const source = await fs.readFile(path.join(DIST, relative), "utf8");
    const mark = source.match(/<a\b[^>]*class=["'][^"']*\bbrand-mark\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/i);
    assert.ok(mark, `${relative}: brand mark`);
    assert.match(mark[1], /<img\b[^>]*src=["'][^"']*static\/images\/kucedra-mark\.svg["'][^>]*alt=["']["']/i, `${relative}: vector logo`);
    assert.equal(mark[1].replace(/<[^>]+>/g, "").trim(), "", `${relative}: visible brand name`);
  }
});

test("Kucedra navbar mark and favicon use separate SVG assets", async () => {
  const source = await fs.readFile(path.join(DIST, "index.html"), "utf8");
  assert.match(source, /<link\b[^>]*rel=["']icon["'][^>]*href=["'][^"']*static\/images\/favicon\.svg["']/i);
  assert.equal(count(source, /static\/images\/kucedra-mark\.svg/g), 1, "homepage navbar mark");
  assert.equal(count(source, /static\/images\/favicon\.svg/g), 1, "homepage favicon");
  await assert.doesNotReject(fs.access(path.join(DIST, "static", "images", "kucedra-mark.svg")));
  await assert.doesNotReject(fs.access(path.join(DIST, "static", "images", "favicon.svg")));
});

test("every page has a logo-left, menu-right navigation header", async () => {
  for (const relative of ["index.html", "research/index.html", "it/index.html"]) {
    const source = await fs.readFile(path.join(DIST, relative), "utf8");
    const header = source.match(/<header\b[^>]*class=["'][^"']*\bsite-header\b[^"']*["'][^>]*>([\s\S]*?)<\/header>/i);
    assert.ok(header, `${relative}: site header`);
    assert.match(header[1], /class=["'][^"']*\bbrand-mark\b/i, `${relative}: left logo`);
    assert.match(
      header[1],
      /<button\b[^>]*class=["'][^"']*\bnav-toggle\b[^"']*["'][^>]*aria-expanded=["']false["'][^>]*aria-controls=["']primary-nav["']/i,
      `${relative}: menu button`,
    );
    const nav = header[1].match(/<nav\b[^>]*id=["']primary-nav["'][^>]*>([\s\S]*?)<\/nav>/i);
    assert.ok(nav, `${relative}: menu panel`);
    assert.equal(count(nav[1], /<a\b/gi), 4, `${relative}: menu item count`);
    assert.doesNotMatch(nav[1], /theme-toggle|data-theme-/i, `${relative}: no menu theme control`);
  }

  const navigation = await fs.readFile(path.join(DIST, "static", "js", "navigation.js"), "utf8");
  const styles = await fs.readFile(path.join(DIST, "static", "css", "styles.css"), "utf8");
  assert.match(navigation, /navigation\.classList\.add\("is-open"\)/);
  assert.match(navigation, /setAttribute\("inert", ""\)/);
  assert.match(navigation, /event\.key === "Escape"/);
  assert.match(styles, /\.brand-mark img\s*\{[^}]*width:\s*clamp\(3rem,/s, "large navigation logo");
  const menuLinkRule = styles.match(/\.primary-nav a\s*\{([^}]*)\}/);
  assert.ok(menuLinkRule, "menu link styles");
  assert.doesNotMatch(menuLinkRule[1], /border-(?:top|bottom)|counter|grid-template/, "plain menu links");
  assert.doesNotMatch(styles, /\.primary-nav a(?:::\s*before|:last-child)/, "no menu counters or trailing divider");

  const makeElement = () => {
    const attributes = new Map();
    const classes = new Set();
    const listeners = new Map();
    return {
      dataset: {},
      focused: false,
      classList: {
        add: (...names) => names.forEach((name) => classes.add(name)),
        remove: (...names) => names.forEach((name) => classes.delete(name)),
        contains: (name) => classes.has(name),
      },
      addEventListener: (type, listener) => listeners.set(type, listener),
      dispatch: (type, event = {}) => listeners.get(type)?.(event),
      focus() { this.focused = true; },
      getAttribute: (name) => attributes.get(name) ?? null,
      setAttribute: (name, value) => attributes.set(name, String(value)),
      removeAttribute: (name) => attributes.delete(name),
      hasAttribute: (name) => attributes.has(name),
      matches: () => false,
      querySelector: () => null,
      querySelectorAll: () => [],
    };
  };

  const toggle = makeElement();
  const menu = makeElement();
  const menuLink = makeElement();
  const shell = makeElement();
  const skipLink = makeElement();
  const body = makeElement();
  const documentElement = makeElement();
  const windowListeners = new Map();
  toggle.setAttribute("aria-expanded", "false");
  toggle.dataset.menuOpenLabel = "Open menu";
  toggle.dataset.menuCloseLabel = "Close menu";
  menuLink.href = "https://kucedra.systems/research/";
  menu.querySelector = (selector) => selector === "a" ? menuLink : null;
  shell.dataset.pageTitle = "Research — Kucedra";
  shell.dataset.pageDescription = "Research";
  shell.dataset.pageCanonical = "https://kucedra.systems/research/";
  shell.dataset.pageKind = "page";
  documentElement.dataset.theme = "auto";
  documentElement.lang = "en";

  const previousGlobals = {
    document: globalThis.document,
    history: globalThis.history,
    window: globalThis.window,
  };
  globalThis.history = {};
  globalThis.window = {
    addEventListener: (type, listener) => windowListeners.set(type, listener),
    location: {
      hash: "",
      href: "https://kucedra.systems/research/",
      pathname: "/research/",
    },
    localStorage: { getItem: () => null, setItem: () => {} },
    matchMedia: () => ({ matches: true }),
    requestAnimationFrame: (callback) => callback(),
    scrollTo: () => {},
    sessionStorage: { getItem: () => null, setItem: () => {} },
  };
  globalThis.document = {
    body,
    documentElement,
    title: "",
    querySelector: (selector) => ({
      ".nav-toggle": toggle,
      ".primary-nav": menu,
      "#page-shell": shell,
      ".skip-link": skipLink,
    })[selector] ?? null,
    querySelectorAll: (selector) => selector === ".primary-nav a" ? [menuLink] : [],
  };

  try {
    const moduleUrl = new URL("../static/js/navigation.js", import.meta.url);
    moduleUrl.searchParams.set("interaction-test", String(Date.now()));
    const { mountNavigation } = await import(moduleUrl.href);
    mountNavigation();
    toggle.dispatch("click");
    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    assert.equal(toggle.getAttribute("aria-label"), "Close menu");
    assert.ok(menu.classList.contains("is-open"));
    assert.ok(body.classList.contains("nav-open"));
    assert.ok(shell.hasAttribute("inert"));
    assert.ok(skipLink.hasAttribute("inert"));
    assert.ok(menuLink.focused);

    windowListeners.get("keydown")?.({ key: "Escape" });
    assert.equal(toggle.getAttribute("aria-expanded"), "false");
    assert.equal(toggle.getAttribute("aria-label"), "Open menu");
    assert.ok(!menu.classList.contains("is-open"));
    assert.ok(!body.classList.contains("nav-open"));
    assert.ok(!shell.hasAttribute("inert"));
    assert.ok(!skipLink.hasAttribute("inert"));
    assert.ok(toggle.focused);
  } finally {
    globalThis.document = previousGlobals.document;
    globalThis.history = previousGlobals.history;
    globalThis.window = previousGlobals.window;
  }
});

test("page typography uses the reduced responsive scale", async () => {
  const [styles, prose] = await Promise.all([
    fs.readFile(path.join(DIST, "static", "css", "styles.css"), "utf8"),
    fs.readFile(path.join(DIST, "static", "css", "prose.css"), "utf8"),
  ]);
  assert.match(styles, /\.page-intro h1\s*\{[^}]*font-size:\s*clamp\(3\.2rem,\s*6\.5vw,\s*7\.5rem\)/s, "page title scale");
  assert.match(styles, /\.journal-article h1\s*\{[^}]*font-size:\s*clamp\(3\.2rem,\s*6\.5vw,\s*7\.5rem\)/s, "article title scale");
  assert.match(styles, /\.primary-nav a\s*\{[^}]*font-size:\s*clamp\(2\.5rem,\s*min\(6vw,\s*9vh\),\s*5\.5rem\)/s, "menu title scale");
  assert.match(prose, /\.prose--article\s*\{[^}]*font-size:\s*clamp\(1\.05rem,\s*1\.15vw,\s*1\.22rem\)/s, "article body scale");
  assert.match(styles, /--font-display:\s*Baskerville,\s*"Baskerville Old Face",\s*"Hoefler Text"/, "classical display font stack");
  assert.match(styles, /--font-body:\s*"Hoefler Text",\s*"Iowan Old Style",\s*Baskerville/, "classical body font stack");
});

test("footer language selector switches to the equivalent English or Italian page", async () => {
  const pairs = [
    ["index.html", "it/index.html"],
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
      const summary = selector[1].match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
      assert.ok(summary, `${relative}: language summary`);
      assert.equal(summary[1].replace(/<[^>]+>/g, "").trim(), language.toUpperCase(), `${relative}: current language only`);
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

test("footer theme selector exposes and synchronizes all persistent theme choices", async () => {
  const documents = [
    { relative: "index.html", labels: ["Auto", "Dark", "Light"] },
    { relative: "it/index.html", labels: ["Auto", "Scuro", "Chiaro"] },
    { relative: "company/index.html", labels: ["Auto", "Dark", "Light"] },
    { relative: "it/company/index.html", labels: ["Auto", "Scuro", "Chiaro"] },
  ];

  for (const { relative, labels } of documents) {
    const source = await fs.readFile(path.join(DIST, relative), "utf8");
    const selector = source.match(/<details\b(?=[^>]*\bdata-theme-selector\b)[^>]*>([\s\S]*?)<\/details>/i);
    assert.ok(selector, `${relative}: theme selector`);
    const summary = selector[1].match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
    assert.ok(summary, `${relative}: theme summary`);
    assert.equal(summary[1].replace(/<[^>]+>/g, "").trim(), labels[0], `${relative}: current theme only`);
    const options = [...selector[1].matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)]
      .map((match) => ({ values: attributes(match[1]), label: match[2].replace(/<[^>]+>/g, "").trim() }));
    assert.deepEqual(options.map((option) => option.values["data-theme-option"]), ["auto", "dark", "light"]);
    assert.deepEqual(options.map((option) => option.label), labels);
    assert.deepEqual(options.map((option) => option.values["aria-pressed"]), ["true", "false", "false"]);
  }

  const [navigation, main] = await Promise.all([
    fs.readFile(path.join(DIST, "static", "js", "navigation.js"), "utf8"),
    fs.readFile(path.join(DIST, "static", "js", "main.js"), "utf8"),
  ]);
  assert.match(navigation, /querySelectorAll\("\[data-theme-selector\]"\)/);
  assert.doesNotMatch(navigation, /\.theme-toggle/);
  assert.match(navigation, /localStorage\.setItem\("kucedra-theme", theme\)/);
  assert.match(navigation, /option\.dataset\.themeOption/);
  assert.match(navigation, /selector\.open = false/);
  assert.match(main, /function mountPage\(\)\s*\{\s*mountNavigation\(\)/);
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
  for (const relative of [
    "sitemap.xml",
    "robots.txt",
    "static/images/favicon.svg",
    "static/images/kucedra-mark.svg",
    "static/images/og-kucedra.png",
    ".nojekyll",
  ]) {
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
