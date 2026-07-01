# html-to-figma-oss

Self-hosted, open-source alternative to `html.to.design`. Turns any **live** webpage
into an editable Figma layer tree — no SaaS backend, no monthly credits, no quota.

Live demo UI: https://figma-inky-ten.vercel.app

## How it works

1. **Extractor** (`lib/extractLayers.js`) opens the target URL in real Chromium,
   injects [`@builder.io/html-to-figma`](https://www.npmjs.com/package/@builder.io/html-to-figma)
   into the page, and runs it *inside the browser context* so it reads real computed
   styles (not guessed CSS). This core logic is shared by three front doors:
   - **CLI** (`extract.js`) — `node extract.js <url>` → writes `layers.json`
   - **Local web UI** (`server/`) — `npm run ui` → paste a URL, download `layers.json`
   - **Hosted web UI** (`api/extract.js`) — the same UI, deployed on Vercel, using
     `playwright-core` + `@sparticuz/chromium` (a Lambda-compatible headless
     Chromium build) instead of a locally-installed browser
2. **Figma plugin** (`figma-plugin/`, a local development plugin — not published to
   the Community) reads `layers.json` and recreates it as native Figma nodes
   (`FrameNode`, `TextNode`, `RectangleNode`, auto-layout, image fills, etc.) via
   the Figma Plugin API.

No SaaS backend rate-limits you — the CLI and local UI run 100% on your machine;
the hosted UI runs on your own Vercel project.

## Setup

```bash
cd html-to-figma-oss
npm install          # installs playwright-core + esbuild, downloads a local
                      # Chromium for playwright (dev-only), and builds
                      # lib/injectSource.generated.js
```

If `postinstall` didn't run for some reason:

```bash
npx playwright install chromium
npm run build-inject
```

Build the Figma plugin (TypeScript -> JS):

```bash
cd figma-plugin
npm install
npm run build         # produces figma-plugin/code.js
```

## Usage

### Option A — CLI

```bash
node extract.js https://example.com
# -> layers.json
```

| Flag | Default | Description |
|---|---|---|
| `--out <file>` | `layers.json` | Output path |
| `--width <px>` | `1440` | Viewport width |
| `--height <px>` | `900` | Viewport height |
| `--wait <ms>` | `500` | Extra wait after load, for lazy-loaded content |
| `--selector <css>` | `body` | Root element to capture |
| `--no-frames` | off | Disable Figma auto-layout inference |
| `--cookies <file>` | — | JSON file of Playwright cookies, for pages behind login |

Example, capturing a specific section of a logged-in page:

```bash
node extract.js https://app.internal.example.com/dashboard \
  --selector "#dashboard-root" \
  --cookies ./cookies.json \
  --wait 1500
```

`cookies.json` is a plain array of Playwright cookie objects
(`[{ "name": "...", "value": "...", "domain": "...", "path": "/" }]`) — the easiest
way to generate one is `await context.cookies()` from a logged-in Playwright session,
or export cookies from your browser with any cookie-export extension. (CLI-only —
the web UIs don't accept cookies yet.)

### Option B — local web UI

```bash
npm run ui
# open http://localhost:4757
```

Paste a URL, click **Extract layers**, click **Download layers.json**.

### Option C — hosted web UI (Vercel)

Same UI as Option B, deployed as a Vercel project: static frontend
(`server/public/`) + one serverless function (`api/extract.js`).

```bash
vercel link      # link to your Vercel project
vercel deploy --prod
```

`vercel.json` sets `buildCommand` (regenerates the inject bundle) and
`outputDirectory` (`server/public`), and gives `api/extract.js` a 60s
`maxDuration` — full page extraction (navigation + JS evaluation + image fill
resolution in the Figma plugin, not this function) can take longer than the
default 10s on some pages.

`api/extract.js` is ESM (see `api/package.json`) because `@sparticuz/chromium`
ships ESM-only — everything else in the repo is CommonJS.

Local caveat: `@sparticuz/chromium`'s bundled binary is Linux-only, so
`api/extract.js` can't be exercised with `vercel dev` on macOS/Windows — it only
runs for real once deployed to Vercel's (Linux) infrastructure. The CLI and
`npm run ui` are unaffected (they use the full `playwright` package with a
natively-installed local browser) and work the same on any OS.

### Then — import into Figma (all three options)

1. Open **Figma Desktop**.
2. `Plugins → Development → Import plugin from manifest…`
3. Select `figma-plugin/manifest.json`.
4. Run the plugin (`Plugins → Development → HTML to Figma (Open Source Importer)`).
5. Drag the downloaded `layers.json` into the plugin window (or click to browse),
   then click **Import into Figma**.

The plugin creates one root frame named "Imported from HTML" containing the full
layer tree, selects it, and zooms the viewport to it.

## Notes / limitations

- Output is **best-effort**, same as any tool in this category (including the paid
  ones). Complex `position: fixed`, nested flex edge cases, custom fonts not
  installed locally, and some gradient/mask combinations may need manual cleanup
  after import.
- Text uses the page's font family/style where available, and falls back to
  Inter/Regular if that font isn't installed in Figma.
- Image fills (`<img>`, `background-image`) are fetched at import time by the
  plugin (`networkAccess` is enabled in `manifest.json` for this reason) and
  embedded as native Figma image fills. If a fetch fails (e.g. CORS, dead link),
  a gray placeholder fill is used instead so the import doesn't abort.
- Nothing is uploaded anywhere except the page you point it at. `layers.json`
  stays on disk (or in your downloads) between the extract and import steps.

## Project layout

```
html-to-figma-oss/
├── lib/extractLayers.js   # shared extraction core (CLI + both web UIs)
├── extract.js             # CLI: URL -> layers.json
├── inject-entry.js        # entry point bundled into lib/injectSource.generated.js
├── build-inject.js        # esbuild bundling step (run via postinstall)
├── scripts/postinstall.js
├── server/                # local web UI (Node http server + static frontend)
│   ├── index.js
│   └── public/
├── api/extract.js         # Vercel serverless function (same UI, hosted)
├── vercel.json
├── package.json
└── figma-plugin/
    ├── manifest.json
    ├── code.ts             # layers.json -> Figma nodes
    ├── ui.html             # drag & drop file picker
    ├── tsconfig.json
    └── package.json
```

## References

- https://github.com/BuilderIO/figma-html (upstream `@builder.io/html-to-figma`)
- https://www.npmjs.com/package/@builder.io/html-to-figma
- https://www.figma.com/plugin-docs/
- https://github.com/Sparticuz/chromium (serverless Chromium for Vercel/Lambda)
