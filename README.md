# html-to-figma-oss

Self-hosted, open-source alternative to `html.to.design`. Turns any **live** webpage
into an editable Figma layer tree — no SaaS backend, no monthly credits, no quota.

Live demo UI: https://figma-inky-ten.vercel.app

## How it works

1. **Extractor** (`lib/extractLayers.js`) opens the target URL in real Chromium,
   injects [`@builder.io/html-to-figma`](https://www.npmjs.com/package/@builder.io/html-to-figma)
   into the page, and runs it _inside the browser context_ so it reads real computed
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

## Accounts & database (Supabase)

The web UI (`server/public/`) is now a small product, not just a form:

- `index.html` — public marketing homepage
- `signin.html` / `signup.html` — email/password + Google/Facebook sign-in, via
  [Supabase Auth](https://supabase.com/docs/guides/auth)
- `dashboard.html` — the actual extractor UI (what used to be at `/`), gated behind sign-in

Every account (however it signs up) is stored in Supabase's `auth.users` table,
plus a `profiles` row created automatically via trigger. Each extraction run
from the dashboard while signed in is logged to an `extractions` table
(url, node count, timestamp). The CLI and the hosted Vercel API are unaffected
— they don't require an account.

**This requires your own free Supabase project** (auth + Postgres) — see
[SUPABASE_SETUP.md](SUPABASE_SETUP.md) for the ~15 minute one-time setup
(create project, run the SQL migration, wire up Google/Facebook OAuth apps).
Until you do that, `signin.html`/`signup.html`/`dashboard.html` will show a
"Supabase is not configured" error — the CLI, local web UI extraction, hosted
API, and Figma plugin all work fine without it.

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

Build the Figma plugin (typecheck + bundle to a single `code.js`):

```bash
cd figma-plugin
npm install
npm run build         # tsc --noEmit typecheck, then esbuild bundle -> code.js
```

## Usage

### Option A — CLI

```bash
node extract.js https://example.com
# -> layers.json
```

| Flag               | Default       | Description                                             |
| ------------------ | ------------- | ------------------------------------------------------- |
| `--out <file>`     | `layers.json` | Output path                                             |
| `--width <px>`     | `1440`        | Viewport width                                          |
| `--height <px>`    | `900`         | Viewport height                                         |
| `--wait <ms>`      | `500`         | Extra wait after load, for lazy-loaded content          |
| `--selector <css>` | `body`        | Root element to capture                                 |
| `--no-frames`      | off           | Disable Figma auto-layout inference                     |
| `--cookies <file>` | —             | JSON file of Playwright cookies, for pages behind login |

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
or export cookies from your browser with any cookie-export extension. The **local web
UI** accepts the same array pasted into its "Cookies (JSON)" field (see Option B); the
hosted UI does not, since it runs on shared infrastructure.

### Option B — local web UI

```bash
npm run ui
# open http://localhost:4757
```

You'll land on the marketing homepage; **Sign in to start** (or **Get started**)
takes you to sign-in/sign-up, then the extractor itself at `/dashboard.html`
(see [Accounts & database](#accounts--database-supabase) — requires a one-time
Supabase setup). Once signed in: paste a URL, click **Extract layers**, click
**Download layers.json**. For pages behind a login, expand **Advanced options**
and paste a JSON array of Playwright cookies into the **Cookies (JSON)** field.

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

> **Security — read before exposing the hosted UI publicly.** The hosted function
> makes your server fetch an arbitrary URL, so it must not be usable as an SSRF
> proxy into your private network or a cloud metadata endpoint. `api/extract.js`
> calls the URL guard with `blockPrivate: true`, which resolves the hostname and
> rejects loopback / link-local / private ranges (`127.0.0.0/8`, `169.254.0.0/16`,
> `10/8`, `172.16/12`, `192.168/16`, `::1`, `fc00::/7`, …). This is best-effort —
> it does **not** defend against DNS rebinding (the browser re-resolves at
> navigation), and the endpoint has **no authentication or rate limiting**. If you
> deploy it publicly, put it behind your own auth/rate-limit (or keep it private).
> The CLI and local UI intentionally skip this check so you can extract your own
> `http://localhost` dev sites.

### Then — import into Figma (all three options)

1. Open **Figma Desktop**.
2. `Plugins → Development → Import plugin from manifest…`
3. Select `figma-plugin/manifest.json`.
4. Run the plugin (`Plugins → Development → HTML to Figma (Open Source Importer)`).
5. Drag the downloaded `layers.json` into the plugin window (or click to browse),
   then click **Import into Figma**.

The plugin creates one root frame named "Imported from HTML" containing the full
layer tree, selects it, and zooms the viewport to it. Progress is reported as it
imports, and any single top-level layer that fails to build is skipped (and
counted) rather than aborting the whole import.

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
├── lib/extractLayers.js   # shared extraction core + SSRF-aware URL guard
├── extract.js             # CLI: URL -> layers.json
├── inject-entry.js        # entry point bundled into lib/injectSource.generated.js
├── build-inject.js        # esbuild bundling step (run via postinstall)
├── scripts/postinstall.js
├── server/                # local web UI (Node http server + static frontend)
│   ├── index.js           # static file server + /env.js (Supabase config) + /api/extract
│   └── public/
│       ├── index.html     # marketing homepage
│       ├── signin.html, signup.html, auth.js  # Supabase email/OAuth sign-in
│       ├── dashboard.html, dashboard.js       # the extractor UI, gated behind sign-in
│       └── supabaseClient.js
├── supabase/migrations/   # SQL: profiles + extractions tables, RLS, trigger
├── SUPABASE_SETUP.md      # one-time Supabase + Google/Facebook OAuth setup
├── api/extract.js         # Vercel serverless function (same UI, hosted)
├── api/env.js             # Vercel equivalent of server/index.js's /env.js route
├── test/                  # node:test unit tests + gated CLI integration test
├── vercel.json
├── package.json
└── figma-plugin/
    ├── manifest.json
    ├── code.ts             # layers.json -> Figma nodes
    ├── build.js            # esbuild bundle -> code.js (single-file for the sandbox)
    ├── lib/fonts.js        # pure, unit-tested font helpers
    ├── ui.html             # drag & drop file picker
    ├── tsconfig.json
    └── package.json
```

## Development

```bash
npm test              # unit tests + a gated CLI integration test (node:test)
npm run format:check  # Prettier style check (also run in CI)
npm run format        # apply Prettier
```

CI (`.github/workflows/ci.yml`) installs deps + Chromium, checks formatting, runs
the tests, and typechecks/bundles the plugin on every push and PR. See
[CONTRIBUTING.md](CONTRIBUTING.md) for the full setup.

## License

[MIT](LICENSE).

## References

- https://github.com/BuilderIO/figma-html (upstream `@builder.io/html-to-figma`)
- https://www.npmjs.com/package/@builder.io/html-to-figma
- https://www.figma.com/plugin-docs/
- https://github.com/Sparticuz/chromium (serverless Chromium for Vercel/Lambda)
