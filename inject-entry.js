// Bundled by build-inject.js into dist/inject.bundle.js and injected into the
// live page via page.addScriptTag(). We do our own bundling (instead of relying
// on the package's prebuilt dist/browser.js) so we control exactly what global
// the browser context ends up with, regardless of how the upstream package
// happens to package its browser build in any given version.
const { htmlToFigma } = require("@builder.io/html-to-figma");

window.__htmlToFigma = htmlToFigma;
