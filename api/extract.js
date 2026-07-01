// Vercel serverless function: POST /api/extract
// Same extraction core as the CLI and the local dev server (lib/extractLayers.js),
// but launches Chromium via playwright-core + @sparticuz/chromium, since a
// Lambda-style function can't ship (or download at runtime) the full ~300MB
// browser that the local `playwright` package bundles.
//
// This file is ESM (see the sibling api/package.json) because @sparticuz/chromium
// ships as an ESM-only package with no CommonJS build.
import chromium from "@sparticuz/chromium";
import { chromium as playwrightChromium } from "playwright-core";
import { extractLayers, isAllowedUrl } from "../lib/extractLayers.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const body = req.body || {};
  if (!body.url || !(await isAllowedUrl(body.url, { blockPrivate: true }))) {
    res.status(400).json({ error: "Please provide a valid, public http(s):// URL." });
    return;
  }

  let browser;
  try {
    browser = await playwrightChromium.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless,
    });

    const layers = await extractLayers(browser, {
      url: body.url,
      width: body.width || 1440,
      height: body.height || 900,
      wait: body.wait ?? 500,
      selector: body.selector || "body",
      useFrames: body.useFrames !== false,
    });

    res.status(200).json({ success: true, layers });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || String(err) });
  } finally {
    if (browser) await browser.close();
  }
}
