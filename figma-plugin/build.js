// Bundles code.ts (and its ./lib/* imports) into a single code.js that the
// Figma plugin sandbox can load — the sandbox has no module system, so the
// output must be one self-contained file. Type-checking is done separately by
// `tsc --noEmit` (see the "typecheck" script); esbuild only transpiles/bundles.
const esbuild = require("esbuild");
const path = require("path");

const watch = process.argv.includes("--watch");

const options = {
  entryPoints: [path.join(__dirname, "code.ts")],
  outfile: path.join(__dirname, "code.js"),
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2017",
};

async function run() {
  if (watch) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
    console.log("Watching figma-plugin/code.ts ...");
  } else {
    await esbuild.build(options);
    console.log("Built figma-plugin/code.js");
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
