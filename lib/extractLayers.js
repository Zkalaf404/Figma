// Core extraction logic shared by the CLI (extract.js), the local dev web UI
// (server/index.js), and the Vercel serverless function (api/extract.js).
// Only the way the browser itself is launched differs between those three.

const dns = require("dns").promises;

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
  try {
    if (cookies && cookies.length) {
      await context.addCookies(cookies);
    }

    const page = await context.newPage();
    await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });

    if (wait > 0) {
      await page.waitForTimeout(wait);
    }

    await page.addScriptTag({ content: getInjectSource() });

    return await page.evaluate(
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
  } finally {
    await context.close();
  }
}

// Returns true if `ip` (a v4 or v6 literal) falls in a loopback, link-local, or
// private range that a public server must not be tricked into fetching (SSRF).
function isPrivateAddress(ip) {
  const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local (cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 0) return true; // 0.0.0.0/8
    return false;
  }
  const lower = ip.toLowerCase();
  if (lower === "::1" || lower === "::") return true; // loopback / unspecified
  if (lower.startsWith("fe80")) return true; // link-local
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // fc00::/7 unique-local
  // IPv4-mapped IPv6, e.g. ::ffff:169.254.169.254
  const mapped = lower.match(/::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  return false;
}

// `blockPrivate` is for untrusted, public callers (the hosted Vercel function):
// it resolves the hostname and rejects any address in a private/loopback range so
// the server can't be used as an SSRF proxy into a cloud metadata endpoint or an
// internal network. The CLI and local web UI leave it off on purpose — extracting
// your own http://localhost dev site is a legitimate local use case.
//
// Note: this is a best-effort check. Playwright re-resolves the hostname when it
// navigates, so a DNS-rebind attacker could return a public IP here and a private
// IP at connection time (TOCTOU). Fully closing that requires pinning the resolved
// IP into the request, which is out of scope for this tool.
async function isAllowedUrl(value, { allowFile = false, blockPrivate = false } = {}) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  const allowed = allowFile ? ["http:", "https:", "file:"] : ["http:", "https:"];
  if (!allowed.includes(parsed.protocol)) return false;
  if (!blockPrivate || parsed.protocol === "file:") return true;

  const host = parsed.hostname.replace(/^\[|\]$/g, ""); // strip IPv6 brackets
  if (isPrivateAddress(host)) return false;
  try {
    const records = await dns.lookup(host, { all: true });
    return records.every((r) => !isPrivateAddress(r.address));
  } catch {
    return false; // unresolvable host -> reject
  }
}

module.exports = { extractLayers, isAllowedUrl, isPrivateAddress };
