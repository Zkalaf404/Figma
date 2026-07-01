// Core extraction logic shared by the CLI (extract.js), the local dev web UI
// (server/index.js), and the Vercel serverless function (api/extract.js).
// Only the way the browser itself is launched differs between those three.

function getInjectSource() {
  try {
    return require("./injectSource.generated");
  } catch {
    require("../build-inject");
    delete require.cache[require.resolve("./injectSource.generated")];
    return require("./injectSource.generated");
  }
}

async function extractLayers(browser, options = {}) {
  const {
    url,
    width = 1440,
    height = 900,
    wait = 500,
    selector = "body",
    useFrames = true,
    cookies = null,
  } = options;

  const context = await browser.newContext({ viewport: { width, height } });
  if (cookies && cookies.length) {
    await context.addCookies(cookies);
  }

  const page = await context.newPage();
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });

  if (wait > 0) {
    await page.waitForTimeout(wait);
  }

  await page.addScriptTag({ content: getInjectSource() });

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
    { selector, useFrames }
  );

  await context.close();
  return layers;
}

function isAllowedUrl(value, { allowFile = false } = {}) {
  try {
    const parsed = new URL(value);
    const allowed = allowFile ? ["http:", "https:", "file:"] : ["http:", "https:"];
    return allowed.includes(parsed.protocol);
  } catch {
    return false;
  }
}

module.exports = { extractLayers, isAllowedUrl };
