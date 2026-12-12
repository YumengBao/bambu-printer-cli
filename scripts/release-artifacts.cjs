// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { sourceFingerprint, sha256File } = require("./build.cjs");

function validateArtifacts(root, { fingerprint = sourceFingerprint(), allowEmulated = false } = {}) {
  const dist = path.join(root, "dist");
  const read = (file) => JSON.parse(fs.readFileSync(path.join(dist, file)));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json")));
  const runtime = JSON.parse(fs.readFileSync(path.join(root, "runtime-lock.json")));
  const files = [];
  const npm = read("build-manifest.json");
  function artifact(meta, expected) {
    assert.equal(meta.artifact, expected, "产物名称不匹配");
    assert.equal(path.basename(expected), expected, "不允许目录路径");
    assert.equal(meta.version, pkg.version, "产物版本不一致");
    assert.equal(meta.name, pkg.name, "包名不一致");
    assert.equal(meta.sourceFingerprint, fingerprint, "产物不是当前源码构建");
    assert.equal(sha256File(path.join(dist, expected)), meta.sha256, "产物哈希不匹配");
    assert.equal(fs.readFileSync(path.join(dist, expected + ".sha256"), "utf8"), `${meta.sha256}  ${expected}\n`);
    files.push(expected, expected + ".sha256");
  }
  function report(name, meta) {
    const result = read(name);
    assert.equal(result.ok, true, "安装验收未通过");
    assert.equal(result.version, pkg.version);
    assert.equal(result.sourceFingerprint, fingerprint);
    assert.equal(result.artifactSha256, meta.sha256, "验收报告对应其他产物");
    files.push(name);
    return result;
  }
  artifact(npm, `${pkg.name.replace(/^@/, "").replace("/", "-")}-${pkg.version}.tgz`);
  report("validation-npm.json", npm);
  files.push("build-manifest.json", "dependencies.json");
  const dependencies = read("dependencies.json");
  assert.equal(dependencies.name, pkg.name);
  assert.equal(dependencies.version, pkg.version);
  for (const target of ["darwin-arm64", "darwin-x64"]) {
    const filename = `standalone-${target}.json`;
    const meta = read(filename);
    artifact(meta, `bambu-cli-${pkg.version}-${target}.tar.gz`);
    assert.equal(meta.target, target);
    assert.equal(meta.node, runtime.version);
    assert.equal(meta.runtimeUrl, runtime.targets[target].url);
    assert.equal(meta.runtimeSha256, runtime.targets[target].sha256);
    assert.equal(meta.npmArtifact, npm.artifact);
    assert.equal(meta.npmSha256, npm.sha256, "独立包必须使用同一个 npm 产物");
    const tested = report(`validation-${target}.json`, meta);
    assert.equal(tested.target, target);
    assert.equal(tested.node, runtime.version);
    if (!allowEmulated) assert.equal(tested.host, target, "发布需要对应架构的原生验收");
    files.push(filename);
  }
  return { npm, files: files.sort() };
}
if (require.main === module) {
  try {
    if (process.argv.length !== 2) throw new Error("用法：node scripts/release-artifacts.cjs");
    console.log(JSON.stringify(validateArtifacts(path.resolve(__dirname, "..")), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { validateArtifacts };
