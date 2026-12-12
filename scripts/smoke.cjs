// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { sourceFingerprint, sha256File } = require("./build.cjs");
const root = path.resolve(__dirname, "..");
const manifest = require("../dist/build-manifest.json");
assert.equal(manifest.sourceFingerprint, sourceFingerprint(), "构建产物已过期");
assert.equal(manifest.sha256, sha256File(path.join(root, "dist", manifest.artifact)));
const work = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-package-"));
const home = path.join(work, "home");
const prefix = path.join(work, "prefix");
fs.mkdirSync(home);
const env = { PATH: process.env.PATH, HOME: home, npm_config_cache: path.join(work, "empty-cache"),
  npm_config_userconfig: path.join(work, "empty-npmrc"), npm_config_registry: "http://127.0.0.1:9" };
function run(command, args, input) {
  const result = spawnSync(command, args, { cwd: work, env, input, encoding: "utf8", timeout: 60000 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}
try {
  run("npm", ["install", "--global", "--prefix", prefix, "--offline", "--ignore-scripts", "--no-audit", "--no-fund", path.join(root, "dist", manifest.artifact)]);
  const cli = path.join(prefix, "bin", "bambu");
  assert.equal(run(cli, ["--version"]).trim(), manifest.version);
  assert.match(run(cli, ["--help"]), /bambu init/);
  const unconfigured = spawnSync(cli, ["status"], { env, encoding: "utf8", timeout: 10000 });
  assert.equal(unconfigured.status, 2);
  const before = JSON.parse(run(cli, ["doctor", "--offline", "--json"]));
  assert.equal(before.ok, true);
  assert.ok(before.tools > 0);
  assert.ok(fs.realpathSync(before.server).startsWith(fs.realpathSync(prefix) + path.sep));
  run(cli, ["init", "--ip", "192.0.2.10", "--serial", "PACKAGETEST", "--model", "P2S", "--access-code-stdin", "--no-check"], "test-only-code\n");
  const after = JSON.parse(run(cli, ["doctor", "--offline", "--json"]));
  assert.equal(after.ok, true);
  assert.equal(fs.statSync(path.join(home, ".config/bambu/config.json")).mode & 0o777, 0o600);
  // 演练不应该触发刚配置的测试地址连接。
  run(cli, ["light", "off", "--dry-run"]);
  fs.writeFileSync(path.join(root, "dist/validation-npm.json"), JSON.stringify({ ok: true,
    version: manifest.version, sourceFingerprint: manifest.sourceFingerprint, artifactSha256: manifest.sha256,
    host: `${process.platform}-${process.arch}`, node: process.versions.node }, null, 2) + "\n");
  console.log("通过：空 HOME / 空 npm 缓存 / 离线全局安装 / CLI 入口 / 初始化 / 真实包内 MCP 握手及工具发现。");
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
