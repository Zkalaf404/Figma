# html-to-figma-oss

Self-hosted, open-source alternative to `html.to.design`. Turns any **live** webpage
into an editable Figma layer tree — no SaaS backend, no monthly credits, no quota.

## How it works

1. **Extractor** (`extract.js`, Node.js + Playwright) opens the target URL in real
   Chromium, injects [`@builder.io/html-to-figma`](https://www.npmjs.com/package/@builder.io/html-to-figma)
   into the page, and runs it *inside the browser context* so it reads real computed
   styles (not guessed CSS). It writes the result to `layers.json`.
2. **Figma plugin** (`figma-plugin/`, a local development plugin — not published to
   the Community) reads `layers.json` and recreates it as native Figma nodes
   (`FrameNode`, `TextNode`, `RectangleNode`, auto-layout, image fills, etc.) via
   the Figma Plugin API.

Everything runs on your machine. There's no server in the middle rate-limiting you.

## Setup

```bash
cd html-to-figma-oss
npm install          # installs playwright + esbuild, downloads Chromium,
                      # and builds dist/inject.bundle.js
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

### 1. Extract a page

```bash
node extract.js https://example.com
# -> layers.json
```

Options:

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
or export cookies from your browser with any cookie-export extension.

### 2. Import into Figma

1. Open **Figma Desktop**.
2. `Plugins → Development → Import plugin from manifest…`
3. Select `figma-plugin/manifest.json`.
4. Run the plugin (`Plugins → Development → HTML to Figma (Open Source Importer)`).
5. Drag `layers.json` into the plugin window (or click to browse), then click
   **Import into Figma**.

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
- Nothing is uploaded anywhere. `layers.json` stays on disk between steps 1 and 2.

## Project layout

```
html-to-figma-oss/
├── extract.js            # CLI: URL -> layers.json
├── inject-entry.js        # entry point bundled into dist/inject.bundle.js
├── build-inject.js        # esbuild bundling step (run via postinstall)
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
