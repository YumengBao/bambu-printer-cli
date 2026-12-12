// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { validateArtifacts } = require("../scripts/release-artifacts.cjs");
function fixture(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-release-test-"));
  const dist = path.join(root, "dist"); fs.mkdirSync(dist);
  const write = (name, value) => fs.writeFileSync(path.join(dist, name), JSON.stringify(value));
  const read = (name) => JSON.parse(fs.readFileSync(path.join(dist, name)));
  const base = { name: "@test/bambu-cli", version: "1.0.0-beta.1", sourceFingerprint: "fixture" };
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify(base));
  const runtime = require("../runtime-lock.json");
  fs.writeFileSync(path.join(root, "runtime-lock.json"), JSON.stringify(runtime));
  function artifact(name, more) {
    const sha256 = createHash("sha256").update(name).digest("hex");
    fs.writeFileSync(path.join(dist, name), name);
    fs.writeFileSync(path.join(dist, name + ".sha256"), `${sha256}  ${name}\n`);
    return { ...base, ...more, artifact: name, sha256 };
  }
  function report(meta, host, target) {
    return { ok: true, ...base, artifactSha256: meta.sha256, host, target, node: runtime.version };
  }
  const npm = artifact("test-bambu-cli-1.0.0-beta.1.tgz");
  write("build-manifest.json", npm); write("dependencies.json", base);
  write("validation-npm.json", report(npm, "darwin-arm64"));
  for (const target of ["darwin-arm64", "darwin-x64"]) {
    const meta = artifact(`bambu-cli-${base.version}-${target}.tar.gz`, { target, node: runtime.version,
      npmArtifact: npm.artifact, npmSha256: npm.sha256, runtimeUrl: runtime.targets[target].url,
      runtimeSha256: runtime.targets[target].sha256 });
    write(`standalone-${target}.json`, meta); write(`validation-${target}.json`, report(meta, target, target));
  }
  const check = (extra = {}) => validateArtifacts(root, { fingerprint: "fixture", ...extra });
  try { fn({ root, dist, write, read, check }); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
}
test("release requires matching artifacts and native installation reports", () => fixture(({ check }) => {
  assert.equal(check().files.length, 13);
}));
test("release rejects Rosetta reports while local diagnosis can explicitly allow them", () => fixture(({ read, write, check }) => {
  const name = "validation-darwin-x64.json";
  write(name, { ...read(name), host: "darwin-arm64" });
  assert.throws(() => check(), /原生验收/);
  assert.equal(check({ allowEmulated: true }).files.length, 13);
}));
test("release rejects altered bytes, stale source and cross-build reports", () => {
  fixture(({ dist, read, check }) => {
    fs.appendFileSync(path.join(dist, read("build-manifest.json").artifact), "tampered");
    assert.throws(() => check(), /哈希/);
  });
  fixture(({ read, write, check }) => {
    write("build-manifest.json", { ...read("build-manifest.json"), sourceFingerprint: "old" });
    assert.throws(() => check(), /当前源码/);
  });
  fixture(({ read, write, check }) => {
    write("validation-npm.json", { ...read("validation-npm.json"), artifactSha256: "old" });
    assert.throws(() => check(), /其他产物/);
  });
});
test("release requires both architectures from the same npm package", () => {
  fixture(({ read, write, check }) => {
    write("standalone-darwin-x64.json", { ...read("standalone-darwin-x64.json"), npmSha256: "other-build" });
    assert.throws(() => check(), /同一个 npm/);
  });
  fixture(({ dist, check }) => {
    fs.unlinkSync(path.join(dist, "validation-darwin-x64.json"));
    assert.throws(() => check(), /ENOENT/);
  });
});
test("release rejects traversal in artifact names", () => fixture(({ read, write, check }) => {
  write("build-manifest.json", { ...read("build-manifest.json"), artifact: "../outside.tgz" });
  assert.throws(() => check(), /产物名称/);
}));


test("npm publishing requires the matching successful installation report", () => fixture(({ root, read, write, dist }) => {
  const { readTestedNpm } = require("../scripts/release.cjs");
  const release = JSON.parse(fs.readFileSync(path.join(root, "package.json")));
  assert.ok(readTestedNpm(root, release, "fixture").integrity.startsWith("sha512-"));
  assert.throws(() => readTestedNpm(root, { ...release, name: "@wrong/name" }, "fixture"), /包名/);
  assert.throws(() => readTestedNpm(root, release, "stale"), /源码/);
  const report = read("validation-npm.json");
  for (const changed of [{ ok: false }, { sourceFingerprint: "stale" }, { artifactSha256: "wrong" }]) {
    write("validation-npm.json", { ...report, ...changed });
    assert.throws(() => readTestedNpm(root, release, "fixture"));
  }
  fs.unlinkSync(path.join(dist, "validation-npm.json"));
  assert.throws(() => readTestedNpm(root, release, "fixture"), /ENOENT/);
}));
