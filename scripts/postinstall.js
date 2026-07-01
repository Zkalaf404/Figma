// On a real dev machine this downloads a local Chromium for `playwright`
// (used by the CLI and the local web UI) and builds the html-to-figma
// inject bundle. On Vercel's build machine (VERCEL=1), the Chromium
// download is skipped — the deployed function uses playwright-core +
// @sparticuz/chromium instead, which fetches its own Linux-compatible
// binary at runtime.
const { execSync } = require("child_process");

if (!process.env.VERCEL) {
  execSync("npx playwright install chromium", { stdio: "inherit" });
}

execSync("node build-inject.js", { stdio: "inherit" });
