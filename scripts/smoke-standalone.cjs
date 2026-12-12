// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { sha256File, sourceFingerprint } = require("./build.cjs");
const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--target" || !["darwin-arm64", "darwin-x64"].includes(args[1]))) throw new Error("用法：npm run test:standalone -- [--target darwin-arm64|darwin-x64]");
const target = args[1] || `${process.platform}-${process.arch}`;
const manifest = JSON.parse(fs.readFileSync(path.join(root, "dist", `standalone-${target}.json`)));
const archive = path.join(root, "dist", manifest.artifact);
assert.equal(sha256File(archive), manifest.sha256);
assert.equal(manifest.sourceFingerprint, sourceFingerprint(), "构建产物已过期");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-standalone-"));
const home = path.join(work, "home with spaces");
const prefix = path.join(home, ".local");
const env = { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin", TMPDIR: work };
fs.mkdirSync(home);
let assertions = 0;
function run(command, argv, { input, status = 0, extra = {} } = {}) {
  const result = spawnSync(command, argv, { cwd: work, env: { ...env, ...extra }, input, encoding: "utf8", timeout: 60000 });
  if (result.error) throw result.error;
  assert.equal(result.status, status, result.stdout + result.stderr);
  assertions++;
  return result;
}
try {
  run("/bin/sh", ["-c", "! command -v node && ! command -v npm"]);
  run("/usr/bin/tar", ["-xzf", archive, "-C", work]);
  const bundle = path.join(work, manifest.artifact.replace(/\.tar\.gz$/, ""));
  const installer = path.join(bundle, "install.sh");
  run("/bin/sh", [installer, "--help"]);
  run("/bin/sh", [installer]);
  const cli = path.join(prefix, "bin/bambu");
  assert.equal(run(cli, ["--version"]).stdout.trim(), manifest.version);
  assert.equal(run("/bin/sh", ["-c", "bambu --version"], { extra: { PATH: path.join(prefix, "bin") + ":" + env.PATH } }).stdout.trim(), manifest.version);
  run(cli, ["status"], { status: 2 });
  const diagnosis = JSON.parse(run(cli, ["doctor", "--offline", "--json"]).stdout);
  assert.equal(diagnosis.node, manifest.node);
  assert.ok(diagnosis.tools > 0);
  assert.ok(fs.realpathSync(diagnosis.server).startsWith(fs.realpathSync(prefix) + path.sep));
  run(cli, ["init", "--ip", "192.0.2.10", "--serial", "STANDALONETEST", "--model", "P2S", "--access-code-stdin", "--no-check"], { input: "test-only-code\n" });
  const config = path.join(home, ".config/bambu/config.json");
  const saved = fs.readFileSync(config, "utf8");
  assert.equal(fs.statSync(config).mode & 0o777, 0o600);
  run(cli, ["doctor", "--offline"]);
  run(cli, ["light", "off", "--dry-run"]);
  // 即使 shell 注入了损坏的 Node.js 参数，私有运行时入口也应保持可用。
  run(cli, ["--version"], { extra: { NODE_OPTIONS: "--require=/missing-module.cjs", NODE_PATH: "/missing" } });
  run("/bin/sh", [installer]);
  assert.equal(fs.readFileSync(config, "utf8"), saved);
  const customPrefix = path.join(work, "custom prefix");
  run("/bin/sh", [installer, "--prefix", customPrefix]);
  assert.equal(run(path.join(customPrefix, "bin/bambu"), ["--version"]).stdout.trim(), manifest.version);
  assert.equal(fs.readFileSync(config, "utf8"), saved);
  const conflict = path.join(work, "conflict");
  fs.mkdirSync(path.join(conflict, "bin"), { recursive: true });
  fs.writeFileSync(path.join(conflict, "bin/bambu"), "existing user command\n");
  run("/bin/sh", [installer, "--prefix", conflict], { status: 2 });
  assert.equal(fs.readFileSync(path.join(conflict, "bin/bambu"), "utf8"), "existing user command\n");
  const current = path.join(prefix, "lib/bambu-cli/current");
  const before = fs.readlinkSync(current);
  // 修改副本模拟同一版本内容冲突；已激活版本必须仍可运行。
  fs.appendFileSync(path.join(bundle, "README.md"), "\nsmoke fixture\n");
  run("/bin/sh", [installer], { status: 2 });
  assert.equal(fs.readlinkSync(current), before);
  assert.equal(run(cli, ["--version"]).stdout.trim(), manifest.version);
  // 使用本地测试版本模拟升级和回退，不发布这个版本。
  const pkgPath = path.join(bundle, "app/package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgPath));
  const metaPath = path.join(bundle, "standalone-manifest.json");
  const meta = JSON.parse(fs.readFileSync(metaPath));
  pkg.version = meta.version = "999.0.0-beta.1";
  fs.writeFileSync(pkgPath, JSON.stringify(pkg));
  fs.writeFileSync(metaPath, JSON.stringify(meta));
  run("/bin/sh", [installer]);
  assert.equal(run(cli, ["--version"]).stdout.trim(), pkg.version);
  assert.equal(fs.readFileSync(config, "utf8"), saved);
  const original = path.join(prefix, "lib/bambu-cli", before, "install.sh");
  run("/bin/sh", [original]);
  assert.equal(run(cli, ["--version"]).stdout.trim(), manifest.version);
  assert.equal(fs.readFileSync(config, "utf8"), saved);
  const report = { ok: true, target, node: manifest.node, version: manifest.version,
    sourceFingerprint: manifest.sourceFingerprint, artifactSha256: manifest.sha256,
    host: `${process.platform}-${process.arch}`, invocations: assertions,
    checks: ["no-system-node-or-npm", "install", "path-entry", "custom-prefix", "private-runtime-mcp", "init", "permissions", "reinstall", "entry-conflict", "same-version-conflict", "upgrade", "rollback", "config-preserved"] };
  fs.writeFileSync(path.join(root, "dist", `validation-${target}.json`), JSON.stringify(report, null, 2) + "\n");
  console.log(`通过 ${target}：无系统 Node/npm 安装、包内 MCP、初始化、重复安装、冲突保护、升级/回退和配置保留。`);
} finally { fs.rmSync(work, { recursive: true, force: true }); }
