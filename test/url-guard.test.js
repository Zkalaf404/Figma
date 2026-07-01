const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isAllowedUrl, isPrivateAddress } = require("../lib/extractLayers");

test("isPrivateAddress flags loopback, private, and link-local IPv4", () => {
  for (const ip of [
    "127.0.0.1",
    "10.0.0.5",
    "172.16.0.1",
    "172.31.255.1",
    "192.168.1.1",
    "169.254.169.254",
    "0.0.0.0",
  ]) {
    assert.equal(isPrivateAddress(ip), true, `${ip} should be private`);
  }
});

test("isPrivateAddress allows public IPv4", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "93.184.216.34", "172.15.0.1", "172.32.0.1"]) {
    assert.equal(isPrivateAddress(ip), false, `${ip} should be public`);
  }
});

test("isPrivateAddress flags loopback/ULA/link-local IPv6 (incl. mapped v4)", () => {
  for (const ip of ["::1", "fe80::1", "fc00::1", "fd12::34", "::ffff:169.254.169.254"]) {
    assert.equal(isPrivateAddress(ip), true, `${ip} should be private`);
  }
  assert.equal(isPrivateAddress("2606:4700:4700::1111"), false);
});

test("isAllowedUrl rejects non-http(s) protocols by default", async () => {
  assert.equal(await isAllowedUrl("ftp://example.com"), false);
  assert.equal(await isAllowedUrl("file:///etc/passwd"), false);
  assert.equal(await isAllowedUrl("not a url"), false);
});

test("isAllowedUrl allows file:// only when allowFile is set (CLI)", async () => {
  assert.equal(await isAllowedUrl("file:///tmp/page.html", { allowFile: true }), true);
});

test("isAllowedUrl allows plain http(s) when blockPrivate is off (CLI / local UI)", async () => {
  assert.equal(await isAllowedUrl("http://localhost:3000"), true);
  assert.equal(await isAllowedUrl("https://example.com"), true);
});

test("isAllowedUrl blocks private/loopback IP literals when blockPrivate is on (hosted API)", async () => {
  assert.equal(
    await isAllowedUrl("http://169.254.169.254/latest/meta-data/", { blockPrivate: true }),
    false
  );
  assert.equal(await isAllowedUrl("http://127.0.0.1/", { blockPrivate: true }), false);
  assert.equal(await isAllowedUrl("http://10.0.0.1/", { blockPrivate: true }), false);
  assert.equal(await isAllowedUrl("http://[::1]/", { blockPrivate: true }), false);
});

test("isAllowedUrl blocks hostnames that resolve to loopback when blockPrivate is on", async () => {
  // localhost resolves to 127.0.0.1 / ::1 on every platform.
  assert.equal(await isAllowedUrl("http://localhost/", { blockPrivate: true }), false);
});

test("isAllowedUrl allows a public IP literal when blockPrivate is on", async () => {
  // IP literal avoids a network DNS lookup so the test is deterministic offline.
  assert.equal(await isAllowedUrl("http://8.8.8.8/", { blockPrivate: true }), true);
});
