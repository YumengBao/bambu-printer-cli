// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { readMetadata, checkGit } = require("./release-preflight.cjs");
const { validateArtifacts } = require("./release-artifacts.cjs");
const { sha256File } = require("./build.cjs");
const root = path.resolve(__dirname, "..");
function readRelease(repo, tag, run = spawnSync) {
  // REST 按 Tag 查询不返回草稿；gh release view 同时处理已发布版本和草稿。
  const result = run("gh", ["release", "view", tag, "--repo", repo, "--json", "databaseId,isDraft,assets"], { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (result.status === 1 && result.stderr.trim() === "release not found") return null;
    throw new Error("无法查询 GitHub Release：" + result.stderr);
  }
  const release = JSON.parse(result.stdout);
  if (!Number.isSafeInteger(release.databaseId) || typeof release.isDraft !== "boolean" || !Array.isArray(release.assets)) throw new Error("GitHub Release 响应缺少必要字段");
  return release;
}
function main(args) {
  if (args.length !== 2 || args[0] !== "--tag") throw new Error("用法：node scripts/github-release.cjs --tag vX.Y.Z[-beta.N]");
  const release = readMetadata(root, args[1]);
  const commit = checkGit(root, release.tag, release.channel);
  const { files } = validateArtifacts(root);
  const repo = process.env.GITHUB_REPOSITORY;
  if (repo !== "YumengBao/bambu-printer-cli") throw new Error("发布仓库与配置不一致");
  const dist = path.join(root, "dist");
  fs.copyFileSync(path.join(root, "runtime-lock.json"), path.join(dist, "runtime-lock.json"));
  files.push("runtime-lock.json");
  const sums = files.map((file) => `${sha256File(path.join(dist, file))}  ${file}\n`).join("");
  fs.writeFileSync(path.join(dist, "SHA256SUMS"), sums);
  files.push("SHA256SUMS");
  const gh = (...argv) => execFileSync("gh", argv, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const existing = readRelease(repo, release.tag);
  if (existing && !existing.isDraft) throw new Error("此版本已发布；不覆盖公开附件，请发布新版本");
  const notes = `版本 ${release.version}\n\n包含 npm 本地安装包、Apple Silicon 独立包和 Intel 独立包。独立包自带 Node.js 与 bambu-mcp，无需预装 Node.js/npm，安装后执行 bambu init。\n\n两个 Mac 架构均已原生安装验收；校验方法：shasum -a 256 -c SHA256SUMS。\n\nnpm 安装：npm install -g ${release.name}@${release.channel}。npm 发布状态见同一 Tag 的 Actions npm 作业；失败时可先下载 .tgz 本地安装。产品级签名和公证尚未配置。\n\n源码提交：${commit}\n安装说明：https://github.com/${repo}/blob/${release.tag}/README.md\n`;
  const notesFile = path.join(dist, "release-notes.md");
  fs.writeFileSync(notesFile, notes);
  if (!existing) gh("release", "create", release.tag, "--repo", repo, "--verify-tag", "--draft", "--title", release.tag, "--notes-file", notesFile);
  // 只有草稿允许重试替换附件；全部上传完成后才公开。
  gh("release", "upload", release.tag, "--repo", repo, "--clobber", ...files.map((file) => path.join(dist, file)));
  const uploaded = readRelease(repo, release.tag);
  if (!uploaded?.isDraft) throw new Error("上传后的 Release 草稿不可用，停止公开");
  for (const file of files) {
    const asset = uploaded.assets.find((item) => item.name === file);
    if (!asset || asset.size !== fs.statSync(path.join(dist, file)).size || asset.digest !== `sha256:${sha256File(path.join(dist, file))}`) throw new Error("上传后校验失败：" + file);
  }
  gh("release", "edit", release.tag, "--repo", repo, "--draft=false", `--prerelease=${release.channel === "beta"}`, `--latest=${release.channel === "latest"}`, "--notes-file", notesFile);
  console.log(`https://github.com/${repo}/releases/tag/${release.tag}`);
}
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { readRelease };
