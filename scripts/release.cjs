// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { readMetadata, checkGit, compareVersions } = require("./release-preflight.cjs");
const { sourceFingerprint, sha256File } = require("./build.cjs");
const { createHash } = require("node:crypto");
const root = path.resolve(__dirname, "..");

function npmQuery(args, registry) {
  const result = spawnSync("npm", ["view", ...args, "--json", "--registry", registry], { cwd: root, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    let error;
    try { error = JSON.parse(result.stdout).error; } catch { /* 非结构化错误不能当作版本不存在。 */ }
    if (["E404", "ETARGET"].includes(error?.code)) return null;
    throw new Error("查询 npm 失败；请核对网络、登录和发布权限后重试");
  }
  return result.stdout.trim() ? JSON.parse(result.stdout) : null;
}
function publishDecision(existing, integrity, current, version) {
  if (existing && existing !== integrity) throw new Error("npm 已存在相同版本，但产物内容不同；必须使用新版本号");
  if (current && compareVersions(current, version) > 0) throw new Error("npm 通道已有更高版本，拒绝回退通道");
  if (existing) return current === version ? "verify" : "advance-tag";
  return "publish";
}
function main(args) {
  const dryRun = args.includes("--dry-run");
  const rest = args.filter((arg) => arg !== "--dry-run");
  if (rest.length !== 2 || rest[0] !== "--tag") throw new Error("用法：npm run release -- --tag vX.Y.Z[-beta.N] [--dry-run]");
  const release = readMetadata(root, rest[1]);
  // 演练允许未提交的候选源码；真实发布必须来自当前版本 Tag。
  const commit = dryRun ? null : checkGit(root, release.tag, release.channel);
  execFileSync("/bin/bash", [path.join(root, "build.sh")], { cwd: root, stdio: "inherit" });
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "dist/build-manifest.json")));
  if (manifest.sourceFingerprint !== sourceFingerprint()) throw new Error("验收后源码发生变化");
  const artifact = path.join(root, "dist", manifest.artifact);
  if (sha256File(artifact) !== manifest.sha256) throw new Error("安装包校验失败");
  const integrity = "sha512-" + createHash("sha512").update(fs.readFileSync(artifact)).digest("base64");
  const plan = { ...release, commit, artifact: manifest.artifact, sha256: manifest.sha256, integrity, dryRun };
  console.log(JSON.stringify(plan, null, 2));
  if (dryRun) return;
  const existing = npmQuery([`${release.name}@${release.version}`, "dist.integrity"], release.registry);
  const current = npmQuery([release.name, `dist-tags.${release.channel}`], release.registry);
  const action = publishDecision(existing, integrity, current, release.version);
  if (action === "publish") {
    execFileSync("npm", ["publish", artifact, "--ignore-scripts", "--registry", release.registry, "--access", "public", "--tag", release.channel], { cwd: root, stdio: "inherit" });
  } else if (action === "advance-tag") {
    execFileSync("npm", ["dist-tag", "add", `${release.name}@${release.version}`, release.channel, "--registry", release.registry], { cwd: root, stdio: "inherit" });
  }
  if (npmQuery([`${release.name}@${release.version}`, "dist.integrity"], release.registry) !== integrity ||
      npmQuery([release.name, `dist-tags.${release.channel}`], release.registry) !== release.version) throw new Error("发布后核对未通过，请检查远端状态后再重试");
  console.log("发布验证通过：" + release.name + "@" + release.version + " → " + release.channel);
}
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { publishDecision };
