#!/usr/bin/env python3
"""Build and serve Asteron's dependency-light static site."""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import threading
import time
from dataclasses import dataclass
from datetime import date, datetime
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

import markdown
import yaml
from minijinja import Environment, load_from_path


ROOT = Path(__file__).resolve().parent
CONTENT_DIR = ROOT / "content"
TEMPLATE_DIR = ROOT / "templates"
STATIC_DIR = ROOT / "static"
DIST_DIR = ROOT / "dist"
STAGING_DIR = ROOT / ".dist-build"


@dataclass(frozen=True)
class BuildContext:
    site_url: str
    base_path: str

    def url_for(self, path: str) -> str:
        normalized = "/" + path.lstrip("/")
        return f"{self.base_path}{normalized}" or "/"

    def absolute_url(self, path: str) -> str:
        normalized = "/" + path.lstrip("/")
        return f"{self.site_url.rstrip('/')}{normalized}"


def read_yaml(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as handle:
        return yaml.safe_load(handle) or {}


def read_markdown(path: Path) -> tuple[dict, str]:
    source = path.read_text(encoding="utf-8")
    if not source.startswith("---\n"):
        return {}, source
    _, front_matter, body = source.split("---", 2)
    return yaml.safe_load(front_matter) or {}, body.lstrip()


def serialize(value: object) -> str:
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    raise TypeError(f"Cannot serialize {type(value).__name__}")


def page_route(path: Path, metadata: dict) -> str:
    if metadata.get("path"):
        return str(metadata["path"])
    relative = path.relative_to(CONTENT_DIR).with_suffix("")
    if relative.as_posix() == "index":
        return "/"
    return f"/{relative.as_posix()}/"


def output_path(route: str, metadata: dict) -> Path:
    if metadata.get("output"):
        return Path(str(metadata["output"]))
    if route == "/":
        return Path("index.html")
    return Path(route.strip("/")) / "index.html"


def markdown_to_html(source: str) -> str:
    return markdown.markdown(
        source,
        extensions=["extra", "sane_lists", "smarty"],
        output_format="html5",
    )


def collect_pages() -> list[dict]:
    pages: list[dict] = []
    for source_path in sorted(CONTENT_DIR.rglob("*.md")):
        metadata, body = read_markdown(source_path)
        if metadata.get("draft", False):
            continue
        route = page_route(source_path, metadata)
        page = {
            **metadata,
            "source_path": source_path,
            "route": route,
            "output_path": output_path(route, metadata),
            "content": markdown_to_html(body),
        }
        pages.append(page)
    return pages


def build_context(site: dict) -> BuildContext:
    site_url = os.environ.get("SITE_URL", site["default_site_url"]).rstrip("/")
    parsed = urlparse(site_url)
    if not parsed.scheme or not parsed.netloc:
        raise ValueError("SITE_URL must be an absolute URL, such as https://example.com")
    return BuildContext(site_url=site_url, base_path=parsed.path.rstrip("/"))


def create_environment() -> Environment:
    return Environment(
        loader=load_from_path(TEMPLATE_DIR),
        auto_escape_callback=lambda _name: True,
        trim_blocks=True,
        lstrip_blocks=True,
    )


def render_site() -> int:
    site = read_yaml(ROOT / "config" / "site.yaml")
    context = build_context(site)
    pages = collect_pages()
    journal = sorted(
        (page for page in pages if page.get("kind") == "article"),
        key=lambda page: str(page.get("date", "")),
        reverse=True,
    )
    research = next(page for page in pages if page.get("kind") == "research")

    if STAGING_DIR.exists():
        shutil.rmtree(STAGING_DIR)
    STAGING_DIR.mkdir(parents=True)
    shutil.copytree(STATIC_DIR, STAGING_DIR / "static")

    environment = create_environment()
    built_at = datetime.now().astimezone().isoformat(timespec="seconds")
    route_map = {page["route"]: page for page in pages}

    for page in pages:
        template_name = page.get("template", "page.html")
        canonical = context.absolute_url(page["route"])
        organization_id = context.absolute_url("/#organization")
        website_id = context.absolute_url("/#website")
        page_node = {
            "@type": "Article" if page.get("kind") == "article" else "WebPage",
            "@id": f"{canonical}#page",
            "name": page["title"],
            "description": page["description"],
            "url": canonical,
            "isPartOf": {"@id": website_id},
        }
        if page.get("kind") == "article":
            page_node.update(
                {
                    "headline": page["title"],
                    "datePublished": page["date"],
                    "articleSection": page["category"],
                    "author": {"@id": organization_id},
                    "publisher": {"@id": organization_id},
                }
            )
        structured_data = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "Organization",
                    "@id": organization_id,
                    "name": site["legal_name"],
                    "url": context.absolute_url("/"),
                    "email": site["contact_email"],
                    "foundingDate": str(site["founded"]),
                },
                {
                    "@type": "WebSite",
                    "@id": website_id,
                    "name": site["name"],
                    "url": context.absolute_url("/"),
                    "publisher": {"@id": organization_id},
                    "inLanguage": site["language"],
                },
                page_node,
            ],
        }

        html = environment.render_template(
            str(template_name),
            site=site,
            page=page,
            pages=pages,
            journal=journal,
            research=research,
            route_map=route_map,
            canonical=canonical,
            built_at=built_at,
            structured_data=json.dumps(structured_data, default=serialize, separators=(",", ":")),
            url_for=context.url_for,
            absolute_url=context.absolute_url,
        )
        destination = STAGING_DIR / page["output_path"]
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(html, encoding="utf-8")

    write_sitemap(STAGING_DIR, pages, context)
    write_robots(STAGING_DIR, context)
    (STAGING_DIR / ".nojekyll").touch()

    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    STAGING_DIR.replace(DIST_DIR)
    print(f"Built {len(pages)} pages into {DIST_DIR.relative_to(ROOT)}/")
    return len(pages)


def write_sitemap(destination: Path, pages: list[dict], context: BuildContext) -> None:
    urls = [
        f"  <url><loc>{context.absolute_url(page['route'])}</loc></url>"
        for page in pages
        if page.get("sitemap", True)
    ]
    sitemap = "\n".join(
        [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
            *urls,
            "</urlset>",
            "",
        ]
    )
    (destination / "sitemap.xml").write_text(sitemap, encoding="utf-8")


def write_robots(destination: Path, context: BuildContext) -> None:
    robots = f"User-agent: *\nAllow: /\nSitemap: {context.absolute_url('/sitemap.xml')}\n"
    (destination / "robots.txt").write_text(robots, encoding="utf-8")


class LinkCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.references: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attribute = "href" if tag in {"a", "link"} else "src" if tag in {"img", "script"} else None
        if not attribute:
            return
        values = dict(attrs)
        if values.get(attribute):
            self.references.append(str(values[attribute]))


def validate_site() -> None:
    site = read_yaml(ROOT / "config" / "site.yaml")
    context = build_context(site)
    errors: list[str] = []
    for html_path in DIST_DIR.rglob("*.html"):
        parser = LinkCollector()
        parser.feed(html_path.read_text(encoding="utf-8"))
        for reference in parser.references:
            parsed = urlparse(reference)
            if parsed.scheme or reference.startswith(("#", "mailto:", "tel:", "data:")):
                continue
            clean_path = parsed.path
            if context.base_path and clean_path.startswith(context.base_path):
                clean_path = clean_path[len(context.base_path) :]
            if clean_path.startswith("/"):
                target = DIST_DIR / clean_path.lstrip("/")
            else:
                target = html_path.parent / clean_path
            if target.is_dir() or clean_path.endswith("/"):
                target /= "index.html"
            if not target.exists():
                errors.append(f"{html_path.relative_to(DIST_DIR)} -> {reference}")
    if errors:
        print("Broken internal references:", file=sys.stderr)
        print("\n".join(f"  {error}" for error in errors), file=sys.stderr)
        raise SystemExit(1)
    print("Validated internal links and static assets")


def source_stamp() -> tuple[tuple[str, int], ...]:
    roots = [CONTENT_DIR, TEMPLATE_DIR, STATIC_DIR, ROOT / "config"]
    return tuple(
        sorted(
            (str(path), path.stat().st_mtime_ns)
            for root in roots
            for path in root.rglob("*")
            if path.is_file()
        )
    )


def watch_sources(stop_event: threading.Event) -> None:
    previous = source_stamp()
    while not stop_event.wait(0.6):
        current = source_stamp()
        if current == previous:
            continue
        previous = current
        try:
            render_site()
            validate_site()
        except Exception as error:  # Keep the development server alive after a bad edit.
            print(f"Rebuild failed: {error}", file=sys.stderr)


def serve(port: int) -> None:
    render_site()
    validate_site()
    stop_event = threading.Event()
    watcher = threading.Thread(target=watch_sources, args=(stop_event,), daemon=True)
    watcher.start()

    class DistHandler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(DIST_DIR), **kwargs)

        def end_headers(self) -> None:
            self.send_header("Cache-Control", "no-cache")
            super().end_headers()

    server = ThreadingHTTPServer(("127.0.0.1", port), DistHandler)
    print(f"Serving http://127.0.0.1:{port} — watching for changes")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping server")
    finally:
        stop_event.set()
        server.server_close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    subparsers = parser.add_subparsers(dest="command", required=True)
    subparsers.add_parser("build", help="Build the site into dist/")
    subparsers.add_parser("check", help="Build and validate internal references")
    serve_parser = subparsers.add_parser("serve", help="Build, serve, and rebuild on changes")
    serve_parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    if args.command == "build":
        render_site()
    elif args.command == "check":
        render_site()
        validate_site()
    else:
        serve(args.port)


if __name__ == "__main__":
    main()
