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

English pages use the root routes and Italian translations mirror them beneath
`content/it/`. Italian front matter uses the English route as `translation_key`,
which lets the footer language selector switch to the equivalent page. Shared
navigation and interface copy for both locales lives in `config/site.yaml`.

## Shader architecture

The homepage renders a full-screen native WebGL ocean adapted from the Earendil
background renderer. Its fragment shader ray-marches a woven wave field, derives
surface normals for reflected day/night skies, adds distance fog and film grain,
and projects click-created ripples into water-space coordinates. A three-headed
engraved sea hydra remains Kucedra-specific: it is uploaded as a WebGL texture and
composited into the final GLSL pass above the animated waterline.

There are three compiled variants: REALTIME, REFINED, and CINEMATIC. Each changes
render resolution, ray-march steps, wave-normal iterations, and sky-noise octaves.
The renderer starts at full quality, samples sustained frame rate, and recompiles
up or down across conservative thresholds. Rendering pauses in background tabs,
GPU resources are released after navigating away, and reduced-motion preferences
ease the WebGL wave clock down to 15% speed without switching to a separate CSS
animation. The site theme cross-fades the shader between its day and night skies.

## Performance notes

- No webfonts, image frameworks, runtime template code, or component library.
- The small HTMX runtime is self-hosted; the page does not depend on a CDN.
- The shader uses one full-screen plane, reduced internal resolution, compile-time
  ray-march counts, tab visibility pausing, and no framebuffer passes.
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
