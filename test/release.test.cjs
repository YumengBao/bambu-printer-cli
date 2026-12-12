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
  const pkg = { version: "2.2.0-beta.1", name: "@yumeng1/bambu-printer-cli", publishConfig: { registry: "https://registry.npmjs.org/", access: "public" } };
  const lock = { name: pkg.name, version: pkg.version, packages: { "": { name: pkg.name, version: pkg.version } } };
  assert.throws(() => checkMetadata(pkg, { ...lock, name: "@wrong/package" }, "v" + pkg.version), /包名/);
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


test("npm publication sends the tested tarball to the selected channel and verifies registry bytes", () => {
  const { publishArtifact } = require("../scripts/release.cjs");
  for (const [version, channel] of [["2.2.0", "latest"], ["2.2.0-beta.4", "beta"]]) {
    const release = { name: "@yumeng1/bambu-printer-cli", version, channel, registry: "https://registry.npmjs.org/" };
    const answers = [null, null, "sha512-tested", version];
    const calls = [];
    assert.equal(publishArtifact(release, "/tested/package.tgz", "sha512-tested", {
      query: () => answers.shift(), run: (...args) => calls.push(args),
    }), "publish");
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].slice(0, 2), ["npm", ["publish", "/tested/package.tgz", "--ignore-scripts", "--registry", release.registry, "--access", "public", "--tag", channel]]);
    assert.equal(answers.length, 0);
  }
});
test("npm retries skip identical publications and reject a failed post-publish check", () => {
  const { publishArtifact } = require("../scripts/release.cjs");
  const release = { name: "@yumeng1/bambu-printer-cli", version: "2.2.0-beta.4", channel: "beta", registry: "https://registry.npmjs.org/" };
  const answers = ["sha512-tested", release.version, "sha512-tested", release.version];
  assert.equal(publishArtifact(release, "/tested/package.tgz", "sha512-tested", {
    query: () => answers.shift(), run: () => assert.fail("must not republish"),
  }), "verify");
  const failed = [null, null, "sha512-wrong"];
  assert.throws(() => publishArtifact(release, "/tested/package.tgz", "sha512-tested", {
    query: () => failed.shift(), run: () => {},
  }), /发布后核对未通过/);
  assert.throws(() => publishArtifact(release, "/tested/package.tgz", "sha512-tested", {
    query: () => { throw new Error("network failure"); }, run: () => assert.fail("must not publish"),
  }), /network failure/);
});
