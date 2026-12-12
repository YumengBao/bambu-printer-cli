// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-beta\.(0|[1-9]\d*))?$/;
function releaseChannel(version) {
  if (typeof version !== "string" || !versionPattern.test(version)) throw new Error("版本只支持 X.Y.Z 或 X.Y.Z-beta.N");
  return version.includes("-beta.") ? "beta" : "latest";
}
function checkMetadata(pkg, lock, tag) {
  const channel = releaseChannel(pkg.version);
  if (pkg.name !== lock.name || pkg.name !== lock.packages?.[""]?.name) throw new Error("包名与锁文件不一致");
  if (pkg.private) throw new Error("private 包不能发布");
  if (lock.version !== pkg.version || lock.packages?.[""]?.version !== pkg.version) throw new Error("包版本与锁文件版本不一致");
  if (tag !== `v${pkg.version}`) throw new Error("Git Tag 与包版本不一致");
  if (pkg.publishConfig?.registry !== "https://registry.npmjs.org/" || pkg.publishConfig?.access !== "public") throw new Error("请显式配置并核对目标 registry 和包访问级别");
  return { version: pkg.version, channel, tag, name: pkg.name, registry: pkg.publishConfig.registry };
}
function compareVersions(a, b) {
  releaseChannel(a); releaseChannel(b);
  const parse = (value) => value.split(/\.|-beta\./).map(Number);
  const aa = parse(a), bb = parse(b);
  for (let i = 0; i < 3; i++) if (aa[i] !== bb[i]) return aa[i] < bb[i] ? -1 : 1;
  if (aa.length === 3 && bb.length !== 3) return 1;
  if (bb.length === 3 && aa.length !== 3) return -1;
  return (aa[3] ?? 0) === (bb[3] ?? 0) ? 0 : aa[3] < bb[3] ? -1 : 1;
}
function checkGit(root, tag, channel) {
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  if (git("status", "--porcelain")) throw new Error("发布需要干净工作区");
  const commit = git("rev-parse", "HEAD");
  if (git("rev-parse", `refs/tags/${tag}^{commit}`) !== commit) throw new Error("发布 Tag 必须指向当前提交");
  if (channel === "latest") {
    git("fetch", "origin", "main");
    try { git("merge-base", "--is-ancestor", commit, "FETCH_HEAD"); }
    catch { throw new Error("正式版提交必须已进入远端 main"); }
  }
  return commit;
}
function readMetadata(root, tag) {
  return checkMetadata(JSON.parse(fs.readFileSync(path.join(root, "package.json"))), JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"))), tag);
}
if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 2 || args[0] !== "--tag") throw new Error("用法：npm run release:check -- --tag vX.Y.Z[-beta.N]");
    console.log(JSON.stringify(readMetadata(path.resolve(__dirname, ".."), args[1]), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { releaseChannel, checkMetadata, compareVersions, checkGit, readMetadata };
