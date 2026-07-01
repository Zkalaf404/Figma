#!/usr/bin/env node
// Minimal local web UI for extract.js. No framework, no external deps beyond
// what the project already has — just http + child_process + fs, since this
// only ever needs to run on localhost for one user.
const http = require("http");
const path = require("path");
const fs = require("fs");
const os = require("os");
const crypto = require("crypto");
const { spawn } = require("child_process");

const ROOT = path.join(__dirname, "..");
const PUBLIC_DIR = path.join(__dirname, "public");
const EXTRACT_SCRIPT = path.join(ROOT, "extract.js");
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 4757;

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

function isAllowedUrl(value) {
  try {
    const parsed = new URL(value);
    return ["http:", "https:", "file:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function runExtract({ url, width, height, wait, selector, useFrames }) {
  const outPath = path.join(os.tmpdir(), `layers-${crypto.randomUUID()}.json`);
  const args = [
    EXTRACT_SCRIPT,
    url,
    "--out",
    outPath,
    "--width",
    String(width || 1440),
    "--height",
    String(height || 900),
    "--wait",
    String(wait ?? 500),
    "--selector",
    selector || "body",
  ];
  if (useFrames === false) args.push("--no-frames");

  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: ROOT });
    let log = "";
    child.stdout.on("data", (d) => (log += d.toString()));
    child.stderr.on("data", (d) => (log += d.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(log || `extract.js exited with code ${code}`));
        return;
      }
      fs.readFile(outPath, "utf8", (err, data) => {
        fs.unlink(outPath, () => {});
        if (err) {
          reject(err);
          return;
        }
        resolve({ log, layers: JSON.parse(data) });
      });
    });
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/api/extract") {
    try {
      const body = await readJsonBody(req);
      if (!body.url || !isAllowedUrl(body.url)) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Please provide a valid http(s):// or file:// URL." }));
        return;
      }
      const result = await runExtract(body);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: true, layers: result.layers, log: result.log }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: false, error: err.message || String(err) }));
    }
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
