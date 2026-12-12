// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { releaseChannel, checkMetadata, compareVersions } = require("../scripts/release-preflight.cjs");
const { validateRuntime, targetsFromArgs, verifyHash } = require("../scripts/standalone.cjs");
const runtime = require("../runtime-lock.json");

test("stable and beta select explicit, separate npm channels", () => {
  assert.equal(releaseChannel("2.2.0"), "latest");
  assert.equal(releaseChannel("2.2.0-beta.1"), "beta");
  for (const version of ["v2.2.0", "2.2.0-rc.1", "2.2.0+build", "2.2", "02.2.0", "2.2.0-beta.01"]) assert.throws(() => releaseChannel(version));
});
test("versions and tag must agree before publication", () => {
  const pkg = { version: "2.2.0-beta.1", name: "@agentkit/bambu-cli", publishConfig: { registry: "https://registry.npmjs.org/", access: "public" } };
  const lock = { version: pkg.version, packages: { "": { version: pkg.version } } };
  assert.equal(checkMetadata(pkg, lock, "v" + pkg.version).channel, "beta");
  assert.throws(() => checkMetadata({ ...pkg, private: true }, lock, "v" + pkg.version));
  assert.throws(() => checkMetadata(pkg, { ...lock, version: "2.2.0" }, "v" + pkg.version));
  assert.throws(() => checkMetadata(pkg, lock, "v2.2.0"));
});
test("release comparison protects channels from version regression", () => {
  assert.equal(compareVersions("2.2.0", "2.2.0-beta.99"), 1);
  assert.equal(compareVersions("2.2.0-beta.2", "2.2.0-beta.10"), -1);
  assert.equal(compareVersions("2.3.0-beta.1", "2.2.0"), 1);
  assert.equal(compareVersions("2.2.0-beta.1", "2.2.0-beta.1"), 0);
});
test("runtime targets and download integrity cannot silently drift", () => {
  for (const target of targetsFromArgs([])) assert.ok(validateRuntime(runtime, target).url.startsWith("https://nodejs.org/"));
  assert.throws(() => validateRuntime(runtime, "linux-arm64"));
  const changed = structuredClone(runtime);
  changed.targets["darwin-arm64"].url = "https://example.com/node.tar.gz";
  assert.throws(() => validateRuntime(changed, "darwin-arm64"));
  assert.throws(() => targetsFromArgs(["--target", "../other"]));
  assert.throws(() => verifyHash(__filename, "0".repeat(64)), /SHA256/);
});

test("publish retries verify identical artifacts and never replace a version", () => {
  const { publishDecision } = require("../scripts/release.cjs");
  assert.equal(publishDecision(null, "sha512-test", null, "2.2.0-beta.1"), "publish");
  assert.equal(publishDecision("sha512-test", "sha512-test", "2.2.0-beta.1", "2.2.0-beta.1"), "verify");
  assert.equal(publishDecision("sha512-test", "sha512-test", "2.2.0-beta.1", "2.2.0-beta.2"), "advance-tag");
  assert.throws(() => publishDecision("sha512-old", "sha512-new", null, "2.2.0"));
  assert.throws(() => publishDecision(null, "sha512-test", "2.3.0", "2.2.0"));
});
