const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");

const result = esbuild.buildSync({
  entryPoints: [path.join(__dirname, "inject-entry.js")],
  bundle: true,
  write: false,
  platform: "browser",
  format: "iife",
  target: "chrome100",
});

const code = result.outputFiles[0].text;

// Emitted as a plain JS module (a string constant) rather than a static asset
// file, so that both `require("./lib/injectSource.generated")` locally and
// Vercel's function bundler (which traces `require`/`import`, not arbitrary
// fs reads) pick it up reliably.
const outPath = path.join(__dirname, "lib", "injectSource.generated.js");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `module.exports = ${JSON.stringify(code)};\n`);

console.log(
  `Built ${path.relative(__dirname, outPath)} (${(code.length / 1024).toFixed(1)} KB, defines window.__htmlToFigma)`
);
