#!/usr/bin/env node

import { createServer } from "node:http";
import { constants as fsConstants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import MarkdownIt from "markdown-it";
import nunjucks from "nunjucks";
import YAML from "yaml";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.join(ROOT, "content");
const TEMPLATE_DIR = path.join(ROOT, "templates");
const STATIC_DIR = path.join(ROOT, "static");
const DIST_DIR = path.join(ROOT, "dist");
const STAGING_DIR = path.join(ROOT, ".dist-build");
const WATCH_ROOTS = [CONTENT_DIR, TEMPLATE_DIR, STATIC_DIR, path.join(ROOT, "config")];

const markdown = new MarkdownIt({
  html: true,
  linkify: false,
  typographer: true,
});

function toPosix(filePath) {
  return filePath.split(path.sep).join("/");
}

async function pathExists(filePath) {
  try {
    await fs.access(filePath, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function walk(directory, predicate = () => true) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(entryPath, predicate)));
    else if (entry.isFile() && predicate(entryPath)) files.push(entryPath);
  }
  return files;
}

async function readYaml(filePath) {
  return YAML.parse(await fs.readFile(filePath, "utf8")) ?? {};
}

async function readMarkdown(filePath) {
  const source = await fs.readFile(filePath, "utf8");
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { metadata: {}, body: source };
  return {
    metadata: YAML.parse(match[1]) ?? {},
    body: match[2].replace(/^\s+/, ""),
  };
}

function pageRoute(filePath, metadata) {
  if (metadata.path) return String(metadata.path);
  const relative = toPosix(path.relative(CONTENT_DIR, filePath)).replace(/\.md$/, "");
  return relative === "index" ? "/" : `/${relative}/`;
}

function pageOutputPath(route, metadata) {
  if (metadata.output) return String(metadata.output);
  return route === "/" ? "index.html" : path.join(route.replace(/^\/+|\/+$/g, ""), "index.html");
}

function localizedRoute(route, language, defaultLanguage) {
  if (language === defaultLanguage) return route;
  return route === "/" ? `/${language}/` : `/${language}${route}`;
}

async function collectPages() {
  const sourceFiles = await walk(CONTENT_DIR, (filePath) => filePath.endsWith(".md"));
  const pages = [];
  for (const sourcePath of sourceFiles) {
    const { metadata, body } = await readMarkdown(sourcePath);
    if (metadata.draft === true) continue;
    const route = pageRoute(sourcePath, metadata);
    pages.push({
      ...metadata,
      source_path: sourcePath,
      route,
      output_path: pageOutputPath(route, metadata),
      content: markdown.render(body),
    });
  }
  return pages;
}

function createBuildContext(site) {
  const siteUrl = (process.env.SITE_URL || site.default_site_url).replace(/\/+$/, "");
  let parsed;
  try {
    parsed = new URL(siteUrl);
  } catch {
    throw new Error("SITE_URL must be an absolute URL, such as https://example.com");
  }
  if (!/^https?:$/.test(parsed.protocol)) {
    throw new Error("SITE_URL must use http or https");
  }
  const basePath = parsed.pathname.replace(/\/+$/, "");
  return {
    siteUrl,
    basePath,
    urlFor(requestPath) {
      const normalized = `/${String(requestPath).replace(/^\/+/, "")}`;
      return `${basePath}${normalized}` || "/";
    },
    absoluteUrl(requestPath) {
      const normalized = `/${String(requestPath).replace(/^\/+/, "")}`;
      return `${siteUrl}${normalized}`;
    },
  };
}

function structuredDataFor(page, site, context, canonical) {
  const organizationId = context.absoluteUrl("/#organization");
  const websiteId = context.absoluteUrl("/#website");
  const pageNode = {
    "@type": page.kind === "article" ? "Article" : "WebPage",
    "@id": `${canonical}#page`,
    name: page.title,
    description: page.description,
    url: canonical,
    isPartOf: { "@id": websiteId },
  };
  if (page.kind === "article") {
    Object.assign(pageNode, {
      headline: page.title,
      datePublished: page.date,
      articleSection: page.category,
      author: { "@id": organizationId },
      publisher: { "@id": organizationId },
    });
  }
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: site.legal_name,
        url: context.absoluteUrl("/"),
        email: site.contact_email,
        foundingDate: String(site.founded),
      },
      {
        "@type": "WebSite",
        "@id": websiteId,
        name: site.name,
        url: context.absoluteUrl("/"),
        publisher: { "@id": organizationId },
        inLanguage: site.language,
      },
      pageNode,
    ],
  };
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

async function writeSitemap(destination, pages, context) {
  const urls = pages
    .filter((page) => page.sitemap !== false)
    .map((page) => `  <url><loc>${escapeXml(context.absoluteUrl(page.route))}</loc></url>`);
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
  await fs.writeFile(path.join(destination, "sitemap.xml"), sitemap, "utf8");
}

async function writeRobots(destination, context) {
  const robots = `User-agent: *\nAllow: /\nSitemap: ${context.absoluteUrl("/sitemap.xml")}\n`;
  await fs.writeFile(path.join(destination, "robots.txt"), robots, "utf8");
}

function createTemplateEnvironment() {
  return nunjucks.configure(TEMPLATE_DIR, {
    autoescape: true,
    lstripBlocks: true,
    noCache: true,
    trimBlocks: true,
  });
}

export async function renderSite() {
  const site = await readYaml(path.join(ROOT, "config", "site.yaml"));
  const context = createBuildContext(site);
  const pages = await collectPages();
  const languages = site.languages?.length
    ? site.languages
    : [{ code: site.language, locale: site.locale, label: site.language }];
  const languageCodes = new Set(languages.map((language) => language.code));
  const translationMap = new Map();

  for (const page of pages) {
    page.language ||= site.language;
    page.translation_key ||= page.route;
    if (!languageCodes.has(page.language)) throw new Error(`Unsupported page language: ${page.language}`);
    const translationId = `${page.translation_key}:${page.language}`;
    if (translationMap.has(translationId)) throw new Error(`Duplicate translation: ${translationId}`);
    translationMap.set(translationId, page);
  }

  for (const language of languages) {
    if (!site.translations?.[language.code]) throw new Error(`Missing site translation: ${language.code}`);
    if (!translationMap.has(`/:${language.code}`)) throw new Error(`Missing homepage translation: ${language.code}`);
  }

  await fs.rm(STAGING_DIR, { force: true, recursive: true });
  await fs.mkdir(STAGING_DIR, { recursive: true });
  await fs.cp(STATIC_DIR, path.join(STAGING_DIR, "static"), { recursive: true });

  const environment = createTemplateEnvironment();
  const builtAt = new Date().toISOString();

  for (const page of pages) {
    const language = languages.find((item) => item.code === page.language);
    const translation = site.translations[page.language];
    const localizedSite = {
      ...site,
      language: language.code,
      locale: language.locale,
      tagline: translation.tagline,
      navigation: translation.navigation,
    };
    const localizedPages = pages.filter((item) => item.language === page.language);
    const journal = localizedPages
      .filter((item) => item.kind === "article")
      .sort((left, right) => String(right.date).localeCompare(String(left.date)));
    const research = localizedPages.find((item) => item.kind === "research");
    if (!research) throw new Error(`The research page is required for ${page.language}`);
    const routeMap = Object.fromEntries(localizedPages.map((item) => [item.route, item]));
    const languageOptions = languages.map((item) => {
      const translatedPage = translationMap.get(`${page.translation_key}:${item.code}`)
        || translationMap.get(`/:${item.code}`);
      return {
        ...item,
        current: item.code === page.language,
        route: translatedPage.route,
        href: context.urlFor(translatedPage.route),
        absolute_href: context.absoluteUrl(translatedPage.route),
      };
    });
    const canonical = context.absoluteUrl(page.route);
    const html = environment.render(page.template || "page.html", {
      site: localizedSite,
      ui: translation.ui,
      page,
      pages,
      journal,
      recent_journal: journal.slice(0, 3),
      research,
      route_map: routeMap,
      canonical,
      built_at: builtAt,
      build_year: builtAt.slice(0, 4),
      language_options: languageOptions,
      structured_data: JSON.stringify(structuredDataFor(page, localizedSite, context, canonical)),
      url_for: context.urlFor,
      localized_url_for: (requestPath) => context.urlFor(localizedRoute(requestPath, page.language, site.language)),
      absolute_url: context.absoluteUrl,
    });
    const destination = path.join(STAGING_DIR, page.output_path);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, html, "utf8");
  }

  await writeSitemap(STAGING_DIR, pages, context);
  await writeRobots(STAGING_DIR, context);
  await fs.writeFile(path.join(STAGING_DIR, ".nojekyll"), "", "utf8");
  await fs.rm(DIST_DIR, { force: true, recursive: true });
  await fs.rename(STAGING_DIR, DIST_DIR);
  console.log(`Built ${pages.length} pages into dist/`);
  return { context, pageCount: pages.length };
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#([0-9]+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}

function routeForOutput(relativePath) {
  const normalized = toPosix(relativePath);
  if (normalized === "index.html") return "/";
  if (normalized.endsWith("/index.html")) return `/${normalized.slice(0, -"index.html".length)}`;
  return `/${normalized}`;
}

async function resolveInternalTarget(reference, htmlPath, context) {
  const decoded = decodeHtmlEntities(reference);
  if (/^(#|mailto:|tel:|data:|javascript:)/i.test(decoded)) return null;
  const relativeHtml = path.relative(DIST_DIR, htmlPath);
  const documentRoute = routeForOutput(relativeHtml);
  const base = `https://kucedra.local${context.basePath}${documentRoute}`;
  const resolved = new URL(decoded, base);
  if (resolved.origin !== "https://kucedra.local") return null;
  let cleanPath = decodeURIComponent(resolved.pathname);
  if (context.basePath && cleanPath.startsWith(`${context.basePath}/`)) {
    cleanPath = cleanPath.slice(context.basePath.length);
  } else if (context.basePath && cleanPath === context.basePath) {
    cleanPath = "/";
  }
  let target = path.join(DIST_DIR, cleanPath.replace(/^\/+/, ""));
  if (cleanPath.endsWith("/")) target = path.join(target, "index.html");
  const relativeTarget = path.relative(DIST_DIR, target);
  if (relativeTarget.startsWith("..") || path.isAbsolute(relativeTarget)) {
    throw new Error(`Reference escapes dist/: ${reference}`);
  }
  return target;
}

export async function validateSite(contextOverride) {
  const site = await readYaml(path.join(ROOT, "config", "site.yaml"));
  const context = contextOverride || createBuildContext(site);
  const htmlFiles = await walk(DIST_DIR, (filePath) => filePath.endsWith(".html"));
  const errors = [];
  for (const htmlPath of htmlFiles) {
    const source = await fs.readFile(htmlPath, "utf8");
    const references = [...source.matchAll(/\b(?:href|src)\s*=\s*(["'])(.*?)\1/gi)].map((match) => match[2]);
    for (const reference of references) {
      const target = await resolveInternalTarget(reference, htmlPath, context);
      if (target && !(await pathExists(target))) {
        errors.push(`${toPosix(path.relative(DIST_DIR, htmlPath))} -> ${reference}`);
      }
    }
  }
  if (errors.length) {
    throw new Error(`Broken internal references:\n${errors.map((error) => `  ${error}`).join("\n")}`);
  }
  console.log("Validated internal links and static assets");
}

async function sourceStamp() {
  const files = (await Promise.all(WATCH_ROOTS.map((root) => walk(root)))).flat();
  const parts = [];
  for (const filePath of files.sort()) {
    const stat = await fs.stat(filePath);
    parts.push(`${filePath}:${stat.mtimeMs}:${stat.size}`);
  }
  return parts.join("|");
}

const mimeTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".glsl", "text/plain; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".txt", "text/plain; charset=utf-8"],
  [".xml", "application/xml; charset=utf-8"],
]);

async function serveFile(request, response, context) {
  if (!new Set(["GET", "HEAD"]).has(request.method)) {
    response.setHeader("Allow", "GET, HEAD");
    response.writeHead(405).end("Method not allowed");
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://kucedra.local").pathname);
  } catch {
    response.writeHead(400).end("Bad request");
    return;
  }
  if (context.basePath && pathname.startsWith(`${context.basePath}/`)) {
    pathname = pathname.slice(context.basePath.length);
  }
  let target = path.join(DIST_DIR, pathname.replace(/^\/+/, ""));
  if (pathname.endsWith("/")) target = path.join(target, "index.html");
  const relativeTarget = path.relative(DIST_DIR, target);
  if (relativeTarget.startsWith("..") || path.isAbsolute(relativeTarget)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  if (await pathExists(target)) {
    const targetStat = await fs.stat(target);
    if (targetStat.isDirectory()) {
      const requestUrl = new URL(request.url, "http://kucedra.local");
      response.writeHead(308, { Location: `${requestUrl.pathname}/${requestUrl.search}` }).end();
      return;
    }
  }
  if (!(await pathExists(target))) {
    target = path.join(DIST_DIR, "404.html");
    response.statusCode = 404;
  }
  const body = await fs.readFile(target);
  response.setHeader("Cache-Control", "no-cache");
  response.setHeader("Content-Type", mimeTypes.get(path.extname(target)) || "application/octet-stream");
  response.setHeader("Content-Length", body.byteLength);
  response.end(request.method === "HEAD" ? undefined : body);
}

async function serve(port) {
  const build = await renderSite();
  await validateSite(build.context);
  let previousStamp = await sourceStamp();
  let rebuilding = false;
  let rebuildQueued = false;

  const rebuild = async () => {
    if (rebuilding) {
      rebuildQueued = true;
      return;
    }
    rebuilding = true;
    try {
      const result = await renderSite();
      await validateSite(result.context);
    } catch (error) {
      console.error(`Rebuild failed: ${error.message}`);
    } finally {
      rebuilding = false;
      if (rebuildQueued) {
        rebuildQueued = false;
        void rebuild();
      }
    }
  };

  const watcher = setInterval(async () => {
    try {
      const currentStamp = await sourceStamp();
      if (currentStamp !== previousStamp) {
        previousStamp = currentStamp;
        void rebuild();
      }
    } catch (error) {
      console.error(`Watcher failed: ${error.message}`);
    }
  }, 600);

  const server = createServer((request, response) => {
    serveFile(request, response, build.context).catch((error) => {
      console.error(error);
      if (!response.headersSent) response.writeHead(500);
      response.end("Internal server error");
    });
  });
  server.on("clientError", (_error, socket) => socket.end("HTTP/1.1 400 Bad Request\r\n\r\n"));
  server.listen(port, "127.0.0.1", () => {
    console.log(`Serving http://127.0.0.1:${port} — watching for changes`);
  });

  const stop = () => {
    clearInterval(watcher);
    server.close(() => process.exit(0));
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

function readPort(args) {
  const index = args.indexOf("--port");
  if (index === -1) return 8000;
  const port = Number.parseInt(args[index + 1], 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("--port must be between 1 and 65535");
  return port;
}

async function main() {
  const command = process.argv[2];
  if (command === "build") {
    await renderSite();
  } else if (command === "check") {
    const build = await renderSite();
    await validateSite(build.context);
  } else if (command === "serve") {
    await serve(readPort(process.argv.slice(3)));
  } else {
    console.error("Usage: node build.js <build|check|serve> [--port 8000]");
    process.exitCode = 1;
  }
}

if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  });
}
