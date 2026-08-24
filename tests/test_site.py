from __future__ import annotations

import unittest
from html.parser import HTMLParser
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"


class DocumentAudit(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.ids: list[str] = []
        self.h1_count = 0
        self.titles = 0
        self.descriptions = 0
        self.canonicals = 0
        self.page_shells = 0
        self.label_targets: set[str] = set()
        self.form_controls: list[tuple[str, str, bool]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if values.get("id"):
            self.ids.append(str(values["id"]))
        if tag == "h1":
            self.h1_count += 1
        if tag == "title":
            self.titles += 1
        if tag == "meta" and values.get("name") == "description" and values.get("content"):
            self.descriptions += 1
        if tag == "link" and values.get("rel") == "canonical" and values.get("href"):
            self.canonicals += 1
        if values.get("id") == "page-shell":
            self.page_shells += 1
        if tag == "label" and values.get("for"):
            self.label_targets.add(str(values["for"]))
        if tag in {"input", "textarea", "select"} and values.get("type") != "hidden":
            self.form_controls.append((tag, str(values.get("id", "")), "aria-label" in values))


class GeneratedSiteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        if not DIST.exists():
            raise RuntimeError("Run `uv run build.py build` before the audit")
        cls.documents = sorted(DIST.rglob("*.html"))

    def test_expected_routes_exist(self) -> None:
        expected = [
            "index.html",
            "research/index.html",
            "company/index.html",
            "journal/index.html",
            "contact/index.html",
            "404.html",
        ]
        for route in expected:
            with self.subTest(route=route):
                self.assertTrue((DIST / route).is_file())

    def test_each_document_has_semantic_and_seo_basics(self) -> None:
        for path in self.documents:
            with self.subTest(path=path.relative_to(DIST)):
                audit = DocumentAudit()
                audit.feed(path.read_text(encoding="utf-8"))
                self.assertEqual(audit.h1_count, 1)
                self.assertEqual(audit.titles, 1)
                self.assertEqual(audit.descriptions, 1)
                self.assertEqual(audit.canonicals, 1)
                self.assertEqual(audit.page_shells, 1)
                self.assertEqual(len(audit.ids), len(set(audit.ids)), "duplicate element ids")

    def test_form_controls_are_labelled(self) -> None:
        contact = DocumentAudit()
        contact.feed((DIST / "contact" / "index.html").read_text(encoding="utf-8"))
        self.assertGreater(len(contact.form_controls), 0)
        for tag, identifier, has_aria_label in contact.form_controls:
            with self.subTest(tag=tag, identifier=identifier):
                self.assertTrue(has_aria_label or identifier in contact.label_targets)

    def test_generated_support_files_exist(self) -> None:
        for relative in ["sitemap.xml", "robots.txt", "static/images/og-asteron.png"]:
            with self.subTest(path=relative):
                self.assertTrue((DIST / relative).is_file())

    def test_initial_transfer_budget_is_bounded(self) -> None:
        files = [
            DIST / "index.html",
            DIST / "static/css/styles.css",
            DIST / "static/css/prose.css",
            DIST / "static/js/main.js",
            DIST / "static/js/navigation.js",
            DIST / "static/js/shader.js",
            DIST / "static/js/contact.js",
            DIST / "static/js/vendor/htmx.min.js",
        ]
        total = sum(path.stat().st_size for path in files)
        self.assertLess(total, 180_000, f"uncompressed core payload is {total} bytes")


if __name__ == "__main__":
    unittest.main()
