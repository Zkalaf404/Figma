const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// This test drives the real CLI against a local file:// fixture, so it needs a
// Playwright-managed Chromium. On a bare machine (no `npx playwright install`)
// it self-skips; CI installs Chromium so it always runs there.
function chromiumAvailable() {
  try {
    const { chromium } = require("playwright");
    const execPath = chromium.executablePath();
    return Boolean(execPath) && fs.existsSync(execPath);
  } catch {
    return false;
  }
}

test(
  "CLI extracts a file:// page into a non-empty layer tree",
  { skip: chromiumAvailable() ? false : "Chromium not installed" },
  () => {
    const repoRoot = path.join(__dirname, "..");
    const fixture = "file://" + path.join(__dirname, "fixtures", "sample.html");
    const out = path.join(os.tmpdir(), `layers-${process.pid}-${Date.now()}.json`);

    try {
      execFileSync("node", ["extract.js", fixture, "--out", out, "--wait", "0"], {
        cwd: repoRoot,
        stdio: "pipe",
      });

      const raw = fs.readFileSync(out, "utf8");
      const data = JSON.parse(raw);
      const layers = Array.isArray(data) ? data : [data];
      assert.ok(layers.length > 0, "expected at least one top-level layer");

      // Walk the tree and confirm we captured real content (a TEXT node exists).
      const types = new Set();
      const walk = (nodes) => {
        for (const n of nodes) {
          if (n && n.type) types.add(n.type);
          if (n && Array.isArray(n.children)) walk(n.children);
        }
      };
      walk(layers);
      assert.ok(types.has("TEXT"), `expected a TEXT node, got types: ${[...types].join(", ")}`);
    } finally {
      if (fs.existsSync(out)) fs.rmSync(out);
    }
  }
);
