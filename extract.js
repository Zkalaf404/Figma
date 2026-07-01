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
const { extractLayers, isAllowedUrl } = require("./lib/extractLayers");

const USAGE =
  "Usage: node extract.js <url> [--out layers.json] [--width 1440] [--height 900] [--wait 500] [--selector body] [--no-frames] [--cookies cookies.json]";

function parseIntOrExit(value, flag) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n)) {
    console.error(`Invalid value for ${flag}: ${JSON.stringify(value)} (expected an integer)`);
    process.exit(1);
  }
  return n;
}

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
        opts.width = parseIntOrExit(rest[++i], "--width");
        break;
      case "--height":
        opts.height = parseIntOrExit(rest[++i], "--height");
        break;
      case "--wait":
        opts.wait = parseIntOrExit(rest[++i], "--wait");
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
      case "--help":
      case "-h":
        console.log(USAGE);
        process.exit(0);
        break;
      default:
        console.warn(`Unknown option ignored: ${arg}`);
    }
  }
  return { url, opts };
}

async function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.includes("--help") || rawArgs.includes("-h")) {
    console.log(USAGE);
    process.exit(0);
  }
  const { url, opts } = parseArgs(rawArgs);
  if (!url) {
    console.error(USAGE);
    process.exit(1);
  }
  if (!(await isAllowedUrl(url, { allowFile: true }))) {
    console.error(`Invalid URL: ${url} (expected http://, https://, or file://)`);
    process.exit(1);
  }

  let cookies = null;
  if (opts.cookies) {
    try {
      cookies = JSON.parse(fs.readFileSync(path.resolve(opts.cookies), "utf8"));
    } catch (err) {
      console.error(`Could not read cookies file ${opts.cookies}: ${err.message}`);
      process.exit(1);
    }
    if (!Array.isArray(cookies)) {
      console.error(
        `Cookies file ${opts.cookies} must contain a JSON array of Playwright cookie objects.`
      );
      process.exit(1);
    }
    console.log(`Loaded ${cookies.length} cookie(s) from ${opts.cookies}`);
  }

  console.log("Launching Chromium...");
  const { chromium } = require("playwright");
  const browser = await chromium.launch();

  console.log(`Navigating to ${url} ...`);
  console.log(`Running extraction on "${opts.selector}" (frames: ${opts.useFrames})...`);
  const layers = await extractLayers(browser, { ...opts, url, cookies });
  await browser.close();

  const outPath = path.resolve(opts.out);
  fs.writeFileSync(outPath, JSON.stringify(layers, null, 2));
  console.log(
    `Saved ${Array.isArray(layers) ? layers.length : 1} top-level layer(s) to ${outPath}`
  );
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Extraction failed:", err);
    process.exit(1);
  });
}

module.exports = { parseArgs, parseIntOrExit };
