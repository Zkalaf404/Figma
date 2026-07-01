# Contributing

Thanks for your interest in improving `html-to-figma-oss`. This is a small,
dependency-light project — contributions of any size are welcome.

## Getting set up

```bash
npm install          # installs deps, downloads a local Chromium (dev-only),
                     # and builds lib/injectSource.generated.js
```

If `postinstall` didn't run:

```bash
npx playwright install chromium
npm run build-inject
```

Build the Figma plugin:

```bash
cd figma-plugin
npm install
npm run build        # typechecks with tsc, then bundles code.js with esbuild
```

## Running tests

```bash
npm test             # node:test — unit tests + a gated CLI integration test
```

The integration test (`test/extract.integration.test.js`) drives the real CLI
against a local `file://` fixture and needs a Playwright-managed Chromium. On a
machine without one it self-skips; CI installs Chromium so it always runs there.

## Code style

Formatting is enforced with Prettier:

```bash
npm run format       # rewrite files in place
npm run format:check # verify (this is what CI runs)
```

## Project shape

- `lib/extractLayers.js` — the single shared extraction core. The CLI, local web
  UI, and hosted Vercel function all call it; only the way the browser launches
  (and the `blockPrivate` URL guard on the public API) differs. Keep new logic
  here rather than forking it per surface.
- `figma-plugin/` — the importer. `code.ts` is bundled to a single `code.js` by
  esbuild (the Figma sandbox has no module system). Pure, testable helpers live
  in `figma-plugin/lib/`.

## Opening a PR

- Keep `npm test` and `npm run format:check` green.
- If you change plugin behavior, run `cd figma-plugin && npm run build` and
  sanity-check an import in Figma Desktop.
