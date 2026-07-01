#!/usr/bin/env node
/**
 * Extracts a live webpage into a Figma-ready layer tree (layers.json) using
 * @builder.io/html-to-figma running inside a real browser (Playwright/Chromium),
 * so it reads real computed styles rather than guessing from raw HTML/CSS.
 *
 * Usage:
 *   node extract.js <url> [options]
 *
 * Options:
 *   --out <file>        Output JSON path (default: layers.json)
 *   --width <px>         Viewport width (default: 1440)
 *   --height <px>        Viewport height (default: 900)
 *   --wait <ms>           Extra wait after load, for lazy content (default: 500)
 *   --selector <css>       Root element to capture (default: body)
 *   --no-frames           Disable Figma auto-layout frame inference
 *   --cookies <file>       JSON file with Playwright cookies for authenticated pages
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

function parseArgs(argv) {
  const [url, ...rest] = argv;
  const opts = {
    out: "layers.json",
    width: 1440,
    height: 900,
    wait: 500,
    selector: "body",
    useFrames: true,
    cookies: null,
  };
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    switch (arg) {
      case "--out":
        opts.out = rest[++i];
        break;
      case "--width":
        opts.width = parseInt(rest[++i], 10);
        break;
      case "--height":
        opts.height = parseInt(rest[++i], 10);
        break;
      case "--wait":
        opts.wait = parseInt(rest[++i], 10);
        break;
      case "--selector":
        opts.selector = rest[++i];
        break;
      case "--no-frames":
        opts.useFrames = false;
        break;
      case "--cookies":
        opts.cookies = rest[++i];
        break;
      default:
        console.warn(`Unknown option ignored: ${arg}`);
    }
  }
  return { url, opts };
}

async function main() {
  const { url, opts } = parseArgs(process.argv.slice(2));
  if (!url) {
    console.error("Usage: node extract.js <url> [--out layers.json] [--width 1440] [--height 900] [--wait 500] [--selector body] [--no-frames] [--cookies cookies.json]");
    process.exit(1);
  }

  const bundlePath = path.join(__dirname, "dist", "inject.bundle.js");
  if (!fs.existsSync(bundlePath)) {
    console.log("Inject bundle not found, building it first...");
    require("./build-inject.js");
  }

  console.log(`Launching Chromium...`);
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: opts.width, height: opts.height },
  });

  if (opts.cookies) {
    const cookies = JSON.parse(fs.readFileSync(path.resolve(opts.cookies), "utf8"));
    await context.addCookies(cookies);
    console.log(`Loaded ${cookies.length} cookie(s) from ${opts.cookies}`);
  }

  const page = await context.newPage();

  console.log(`Navigating to ${url} ...`);
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });

  if (opts.wait > 0) {
    await page.waitForTimeout(opts.wait);
  }

  console.log("Injecting html-to-figma...");
  await page.addScriptTag({ path: bundlePath });

  console.log(`Running extraction on "${opts.selector}" (frames: ${opts.useFrames})...`);
  const layers = await page.evaluate(
    async ({ selector, useFrames }) => {
      if (!window.__htmlToFigma) {
        throw new Error("window.__htmlToFigma was not injected correctly");
      }
      const result = await window.__htmlToFigma(selector, useFrames);

      // html-to-figma attaches a `ref` (live DOM Element/Node) to every layer
      // for internal use. DOM nodes can't cross the Playwright evaluate()
      // boundary (not JSON-serializable, and often circular), so strip them
      // out here, inside the page, before the result is sent back to Node.
      const seen = new WeakSet();
      function strip(value) {
        if (value && typeof value === "object") {
          if (value instanceof Node) return undefined;
          if (seen.has(value)) return undefined;
          seen.add(value);
          if (Array.isArray(value)) {
            return value.map(strip).filter((v) => v !== undefined);
          }
          const out = {};
          for (const key of Object.keys(value)) {
            if (key === "ref") continue;
            const strippedValue = strip(value[key]);
            if (strippedValue !== undefined) out[key] = strippedValue;
          }
          return out;
        }
        return value;
      }
      return strip(result);
    },
    { selector: opts.selector, useFrames: opts.useFrames }
  );

  const outPath = path.resolve(opts.out);
  fs.writeFileSync(outPath, JSON.stringify(layers, null, 2));
  console.log(`Saved ${Array.isArray(layers) ? layers.length : 1} top-level layer(s) to ${outPath}`);

  await browser.close();
}

main().catch((err) => {
  console.error("Extraction failed:", err);
  process.exit(1);
});
