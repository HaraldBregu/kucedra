# Asteron

Asteron is a handcrafted, static company site for a fictional autonomous-systems
research organization. It uses Markdown content, MiniJinja templates, modern CSS,
small vanilla JavaScript modules, HTMX-enhanced navigation, and a native WebGL
signal field. The complete site remains readable and navigable without JavaScript.

## Requirements

- [uv](https://docs.astral.sh/uv/) 0.11 or newer
- Python 3.11 or newer (uv can select an installed compatible interpreter)

No Node build step is required.

## Local development

Install the locked dependencies and start the rebuilding development server:

```bash
uv sync --frozen
uv run build.py serve
```

Open <http://127.0.0.1:8000>. The server polls `content/`, `templates/`,
`static/`, and `config/`, then rebuilds when a source file changes. Use a
different port with `uv run build.py serve --port 8080`.

## Build and validation

```bash
uv run build.py build
uv run build.py check
uv run python -m unittest discover -s tests
```

`build` writes the complete deployable site to `dist/`. `check` also validates
internal links and referenced assets. The generated-site audit checks core routes,
semantic heading structure, SEO metadata, form labels, duplicate IDs, support
files, and the uncompressed critical transfer budget.

Set `SITE_URL` to produce canonicals and asset paths for another host or a GitHub
Pages project subpath:

```bash
SITE_URL=https://example.github.io/asteron uv run build.py build
```

The OpenGraph PNG is checked in. Regenerate it from its dependency-free procedural
source when the visual changes:

```bash
uv run python scripts/generate_og.py
```

## Content and structure

```text
.
├── .github/workflows/deploy.yml
├── config/site.yaml
├── content/
│   ├── index.md
│   ├── research.md
│   ├── company.md
│   ├── journal.md
│   ├── contact.md
│   ├── 404.md
│   └── journal/*.md
├── templates/
│   ├── layout.html
│   ├── page.html
│   ├── pages/*.html
│   └── partials/footer.html
├── static/
│   ├── css/{styles,prose}.css
│   ├── js/{main,navigation,shader,contact}.js
│   ├── js/vendor/htmx.min.js
│   ├── shaders/{signal.vert,signal.frag}.glsl
│   └── images/
├── scripts/generate_og.py
├── tests/test_site.py
├── build.py
├── pyproject.toml
└── uv.lock
```

Page copy and structured page data live in YAML front matter and Markdown. Add a
journal record beneath `content/journal/` with `kind: article`; the journal index,
homepage recency list, sitemap, metadata, and route are generated automatically.

## Shader architecture

The homepage renderer draws one full-screen triangle in WebGL 1. Its fragment
shader layers a slowly drifting scalar field at several synthetic depths. Noise-
warped sine potentials are quantized into contour bands, then combined with
elliptical propagation paths and a depth haze. Pointer input offsets the sampling
field slightly, creating perspective without moving interface content.

There are three compiled variants: LOW (6 field layers), MEDIUM (9), and HIGH
(13). The renderer selects a starting profile from viewport and device capability,
samples frame rate, and recompiles downward or upward when sustained performance
crosses conservative thresholds. Resolution scale changes with each profile.
Rendering pauses in background tabs and the WebGL context is released after
navigating away. Reduced-motion users receive the static CSS field instead.

## Performance notes

- No webfonts, image frameworks, runtime template code, or component library.
- One small self-hosted navigation dependency; all other browser code is native.
- The shader uses a single triangle, capped pixel ratios, compile-time layer counts,
  tab visibility pausing, and no geometry, textures, or framebuffer passes.
- The OpenGraph raster is excluded from page rendering; the in-page texture is a
  tiny tiled SVG and the large systems diagram is inline vector geometry.
- Content is server-rendered static HTML. HTMX swaps only the page shell while
  preserving real URLs, history, SEO documents, and standard-link fallback.

## GitHub Pages deployment

1. Create a GitHub repository and push this directory with the default branch
   named `main`.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main` or run **Deploy Asteron to GitHub Pages** manually from the
   Actions tab.

The workflow installs current supported action majors, uses the uv lockfile,
builds with the Pages-provided base URL, validates the output, uploads `dist/`,
and deploys through GitHub's Pages environment. A failed build or audit prevents
deployment; the prior Pages release remains available for rollback.

## Contact form behavior

GitHub Pages has no form backend. The contact form performs native constraint
validation and prepares a prefilled `mailto:` message. It explicitly tells users
that their content stays in the browser and that submission opens their configured
email application. Connect a real endpoint only when the fictional contact address
is replaced with an operated mailbox and an appropriate privacy policy exists.
