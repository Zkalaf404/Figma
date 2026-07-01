#!/usr/bin/env node
// Minimal local web UI for extract.js. No framework, no external deps beyond
// what the project already has — just http + fs, since this only ever needs
// to run on localhost for one user. Shares its extraction logic with the CLI
// and the Vercel serverless function via lib/extractLayers.js.
const http = require("http");
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");
const { extractLayers, isAllowedUrl } = require("../lib/extractLayers");

const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 4757;

// Minimal .env loader (no dotenv dependency, to keep this zero-build-step).
// Only used for Supabase config right now; existing process.env values win.
function loadEnvFile() {
  const envPath = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnvFile();

// Serves runtime config (Supabase URL/anon key) as a script the frontend
// loads before supabaseClient.js, so these values never get hardcoded into
// the static files or committed to git. See SUPABASE_SETUP.md.
function serveEnvScript(res) {
  const body =
    `window.__SUPABASE_URL__ = ${JSON.stringify(process.env.SUPABASE_URL || "")};\n` +
    `window.__SUPABASE_ANON_KEY__ = ${JSON.stringify(process.env.SUPABASE_ANON_KEY || "")};\n`;
  res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
  res.end(body);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function serveStatic(req, res) {
  const reqPath = req.url === "/" ? "/index.html" : req.url;
  const filePath = path.join(PUBLIC_DIR, path.normalize(reqPath).replace(/^(\.\.[/\\])+/, ""));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(data);
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1e6) req.destroy();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/api/extract") {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid JSON body." }));
      return;
    }
    if (!body.url || !(await isAllowedUrl(body.url))) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Please provide a valid http(s):// URL." }));
      return;
    }
    if (body.cookies != null && !Array.isArray(body.cookies)) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({ error: "cookies must be a JSON array of Playwright cookie objects." })
      );
      return;
    }

    let browser;
    try {
      browser = await chromium.launch();
      const layers = await extractLayers(browser, {
        url: body.url,
        width: body.width || 1440,
        height: body.height || 900,
        wait: body.wait ?? 500,
        selector: body.selector || "body",
        useFrames: body.useFrames !== false,
        cookies: Array.isArray(body.cookies) ? body.cookies : null,
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: true, layers }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: false, error: err.message || String(err) }));
    } finally {
      if (browser) await browser.close();
    }
    return;
  }
  if (req.method === "GET" && req.url === "/env.js") {
    serveEnvScript(res);
    return;
  }
  if (req.method === "GET") {
    serveStatic(req, res);
    return;
  }
  res.writeHead(405);
  res.end("Method not allowed");
});

server.listen(PORT, () => {
  console.log(`html-to-figma UI running at http://localhost:${PORT}`);
});
