const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  pickFontFamily,
  pickFontStyle,
  resolveFontName,
  DEFAULT_FONT,
} = require("../figma-plugin/lib/fonts.js");

test("pickFontFamily returns the first concrete family in a stack", () => {
  assert.equal(pickFontFamily('"Roboto", system-ui, sans-serif'), "Roboto");
  assert.equal(pickFontFamily("Georgia, serif"), "Georgia");
});

test("pickFontFamily maps a pure-generic stack to a Figma font", () => {
  assert.equal(pickFontFamily("sans-serif"), "Inter");
  assert.equal(pickFontFamily("serif"), "Times New Roman");
  assert.equal(pickFontFamily("monospace"), "Roboto Mono");
  assert.equal(pickFontFamily("system-ui, -apple-system"), "Inter");
});

test("pickFontStyle maps weight and italic to a Figma style", () => {
  assert.equal(pickFontStyle(400, false), "Regular");
  assert.equal(pickFontStyle(500, false), "Regular");
  assert.equal(pickFontStyle(600, false), "Bold");
  assert.equal(pickFontStyle(700, false), "Bold");
  assert.equal(pickFontStyle(400, true), "Italic");
  assert.equal(pickFontStyle(800, true), "Bold Italic");
  assert.equal(pickFontStyle(undefined, false), "Regular");
});

test("resolveFontName prefers an explicit fontName", () => {
  assert.deepEqual(resolveFontName({ fontName: { family: "Lato", style: "Black" } }), {
    family: "Lato",
    style: "Black",
  });
});

test("resolveFontName derives from a CSS stack + weight", () => {
  assert.deepEqual(resolveFontName({ fontFamily: '"Open Sans", sans-serif', fontWeight: 700 }), {
    family: "Open Sans",
    style: "Bold",
  });
});

test("resolveFontName falls back to the default font", () => {
  assert.deepEqual(resolveFontName({}), { ...DEFAULT_FONT });
});
