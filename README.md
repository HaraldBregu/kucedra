# Kucedra

Kucedra is a handcrafted, static company site for a fictional autonomous-systems
research organization. It uses Markdown content, Nunjucks templates, modern CSS,
small vanilla JavaScript modules, HTMX-enhanced navigation, and a Three.js WebGL
sand-and-sky scene. The complete site remains readable and navigable without JavaScript.

## Requirements

- Node.js 22 or newer
- npm 10 or newer

No Python runtime or scripts are used.

## Local development

Install the locked dependencies and start the rebuilding development server:

```bash
npm ci
npm run dev
```

Open <http://127.0.0.1:8000>. The server polls `content/`, `templates/`,
`static/`, and `config/`, then rebuilds when a source file changes. Use a
different port with `npm run dev -- --port 8080`.

## Build and validation

```bash
npm run build
npm run check
npm test
```

`build` writes the complete deployable site to `dist/`. `check` also validates
internal links and referenced assets. The generated-site audit checks core routes,
semantic heading structure, SEO metadata, form labels, duplicate IDs, support
files, and the uncompressed critical transfer budget.

Set `SITE_URL` to produce canonicals and asset paths for another host or a GitHub
Pages project subpath:

```bash
SITE_URL=https://example.github.io/kucedra npm run build
```

The OpenGraph PNG is checked in. Regenerate it from its dependency-free procedural
source when the visual changes:

```bash
npm run generate:og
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
│   ├── js/{main,navigation,night-water,contact}.js
│   ├── js/vendor/htmx.min.js
│   ├── shaders/{night-water.vert,night-water.frag}.glsl
│   └── images/
├── scripts/generate-og.js
├── tests/site.test.js
├── build.js
├── package.json
└── package-lock.json
```

Page copy and structured page data live in YAML front matter and Markdown. Add a
journal record beneath `content/journal/` with `kind: article`; the journal index,
sitemap, metadata, and route are generated automatically.

## Shader architecture

The homepage renders a full-screen native WebGL shader. Its fragment shader
builds a displaced night ocean from choppy directional waves, distance-faded
micro-ripples, crest edges, and pixel-scale moon glints. The moving surface
reflects magnitude-varied stars, galactic dust, a textured moon, layered cloud,
and horizon airglow. A three-headed engraved sea hydra rises through the water in
an ink-black, aged-parchment, and oxidized-teal palette shared by the interface,
live shader, and reduced-motion fallback. The live scene uploads the transparent
hydra as a WebGL texture and composites its centered, responsive placement in the
fragment shader. Pointer input adds camera parallax without moving the interface
content.

There are three compiled variants: REALTIME (4 wave layers), REFINED (5), and
CINEMATIC (6). The renderer selects a starting profile from viewport and device
capability, samples frame rate, and recompiles downward or upward when sustained
performance crosses conservative thresholds. Resolution scale changes with each
profile. Rendering pauses in background tabs and GPU resources are released after
navigating away. Reduced-motion users receive the static CSS night-ocean scene
instead.

## Performance notes

- No webfonts, image frameworks, runtime template code, or component library.
- The small HTMX runtime is self-hosted; the page does not depend on a CDN.
- The shader uses one plane, capped pixel ratios, compile-time terrain step counts,
  tab visibility pausing, and no texture downloads or framebuffer passes.
- The OpenGraph raster is excluded from page rendering; the in-page texture is a
  tiny tiled SVG and the large systems diagram is inline vector geometry.
- Content is server-rendered static HTML. HTMX swaps only the page shell while
  preserving real URLs, history, SEO documents, and standard-link fallback.

## GitHub Pages deployment

1. Create a GitHub repository and push this directory with the default branch
   named `main`.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main` or run **Deploy Kucedra to GitHub Pages** manually from the
   Actions tab.

The workflow installs current supported action majors, uses the npm lockfile,
builds with the Pages-provided base URL, validates the output, uploads `dist/`,
and deploys through GitHub's Pages environment. A failed build or audit prevents
deployment; the prior Pages release remains available for rollback.

## Contact form behavior

GitHub Pages has no form backend. The contact form performs native constraint
validation and prepares a prefilled `mailto:` message. It explicitly tells users
that their content stays in the browser and that submission opens their configured
email application. Connect a real endpoint only when the fictional contact address
is replaced with an operated mailbox and an appropriate privacy policy exists.
