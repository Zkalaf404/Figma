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
const { extractLayers, isAllowedUrl } = require("./lib/extractLayers");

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
  if (!isAllowedUrl(url, { allowFile: true })) {
    console.error(`Invalid URL: ${url} (expected http://, https://, or file://)`);
    process.exit(1);
  }

  let cookies = null;
  if (opts.cookies) {
    cookies = JSON.parse(fs.readFileSync(path.resolve(opts.cookies), "utf8"));
    console.log(`Loaded ${cookies.length} cookie(s) from ${opts.cookies}`);
  }

  console.log("Launching Chromium...");
  const browser = await chromium.launch();

  console.log(`Navigating to ${url} ...`);
  console.log(`Running extraction on "${opts.selector}" (frames: ${opts.useFrames})...`);
  const layers = await extractLayers(browser, { ...opts, url, cookies });
  await browser.close();

  const outPath = path.resolve(opts.out);
  fs.writeFileSync(outPath, JSON.stringify(layers, null, 2));
  console.log(`Saved ${Array.isArray(layers) ? layers.length : 1} top-level layer(s) to ${outPath}`);
}

main().catch((err) => {
  console.error("Extraction failed:", err);
  process.exit(1);
});
