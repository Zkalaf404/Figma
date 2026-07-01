const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseArgs, parseIntOrExit } = require("../extract.js");

test("parseArgs uses defaults when only a URL is given", () => {
  const { url, opts } = parseArgs(["https://example.com"]);
  assert.equal(url, "https://example.com");
  assert.deepEqual(opts, {
    out: "layers.json",
    width: 1440,
    height: 900,
    wait: 500,
    selector: "body",
    useFrames: true,
    cookies: null,
  });
});

test("parseArgs maps every flag", () => {
  const { opts } = parseArgs([
    "https://example.com",
    "--out",
    "o.json",
    "--width",
    "800",
    "--height",
    "600",
    "--wait",
    "1500",
    "--selector",
    "#root",
    "--no-frames",
    "--cookies",
    "c.json",
  ]);
  assert.equal(opts.out, "o.json");
  assert.equal(opts.width, 800);
  assert.equal(opts.height, 600);
  assert.equal(opts.wait, 1500);
  assert.equal(opts.selector, "#root");
  assert.equal(opts.useFrames, false);
  assert.equal(opts.cookies, "c.json");
});

test("parseIntOrExit parses valid integers", () => {
  assert.equal(parseIntOrExit("42", "--width"), 42);
  assert.equal(parseIntOrExit("0", "--wait"), 0);
});

test("parseIntOrExit exits the process on non-numeric input", () => {
  const originalExit = process.exit;
  const originalError = console.error;
  let exitCode = null;
  process.exit = (code) => {
    exitCode = code;
    throw new Error("__exit__"); // stop execution the way process.exit would
  };
  console.error = () => {};
  try {
    assert.throws(() => parseIntOrExit("abc", "--width"), /__exit__/);
    assert.equal(exitCode, 1);
  } finally {
    process.exit = originalExit;
    console.error = originalError;
  }
});
