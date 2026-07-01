const esbuild = require("esbuild");
const path = require("path");

esbuild.buildSync({
  entryPoints: [path.join(__dirname, "inject-entry.js")],
  outfile: path.join(__dirname, "dist", "inject.bundle.js"),
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "chrome100",
  logLevel: "info",
});

console.log("Built dist/inject.bundle.js (defines window.__htmlToFigma)");
