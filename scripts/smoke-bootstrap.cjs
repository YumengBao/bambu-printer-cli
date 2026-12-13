// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { sourceFingerprint } = require("./build.cjs");
const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const target = `${process.platform}-${process.arch}`;
if (!["darwin-arm64", "darwin-x64"].includes(target)) throw new Error("安装入口验收需要原生 macOS");
if (args.length && (args.length !== 2 || args[0] !== "--version" || !/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(args[1]))) {
  throw new Error("用法：node scripts/smoke-bootstrap.cjs [--version X.Y.Z[-beta.N]]（无参数使用当前构建，指定版本则真实联网下载）");
}
const online = args.length > 0;
const meta = online ? null : JSON.parse(fs.readFileSync(path.join(root, "dist", `standalone-${target}.json`)));
if (meta) assert.equal(meta.sourceFingerprint, sourceFingerprint(), "构建产物已过期");
const version = online ? args[1] : meta.version;
const work = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-bootstrap-smoke-"));
const home = path.join(work, "home with spaces");
const prefix = path.join(home, "custom user's prefix");
const temp = path.join(work, "temp");
fs.mkdirSync(home);
fs.mkdirSync(temp);
const env = { HOME: home, TMPDIR: temp, PATH: "/usr/bin:/bin:/usr/sbin:/sbin", FIXTURE_DIST: path.join(root, "dist") };
function run(command, argv, options = {}) {
  const result = spawnSync(command, argv, { cwd: work, env, encoding: "utf8", timeout: online ? 720000 : 120000, ...options });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result;
}
try {
  run("/bin/sh", ["-c", "! command -v node && ! command -v npm && ! command -v brew"]);
  const config = path.join(home, ".config/bambu/config.json");
  fs.mkdirSync(path.dirname(config), { recursive: true });
  const original = '{"test":"preserve user configuration without reading it"}\n';
  fs.writeFileSync(config, original, { mode: 0o600 });
  // 离线验收仅替换 HTTP 传输，解压、安装、私有 Node 与 MCP 握手均执行真实代码。
  const transport = online ? "" : `curl() {
  output=
  while [ "$#" -gt 0 ]; do
    case "$1" in --output) output=$2; shift 2 ;; *) url=$1; shift ;; esac
  done
  /bin/cp "$FIXTURE_DIST/\${url##*/}" "$output"
}
`;
  const input = transport + fs.readFileSync(path.join(root, "install.sh"), "utf8");
  const invocation = ["-s", "--", "--version", version, "--prefix", prefix];
  const first = run("/bin/sh", invocation, { input });
  const cli = path.join(prefix, "bin/bambu");
  assert.equal(run(cli, ["--version"]).stdout.trim(), version);
  const diagnosis = JSON.parse(run(cli, ["doctor", "--offline", "--config", path.join(work, "unconfigured.json"), "--json"]).stdout);
  assert.ok(diagnosis.tools > 0);
  assert.ok(fs.realpathSync(diagnosis.server).startsWith(fs.realpathSync(prefix) + path.sep));
  const node = path.join(fs.realpathSync(path.join(prefix, "lib/bambu-cli/current")), "runtime/bin/node");
  assert.equal(run(node, ["-p", "process.arch"]).stdout.trim(), process.arch);
  run("/bin/sh", invocation, { input });
  assert.equal(fs.readFileSync(config, "utf8"), original);
  assert.ok(!fs.existsSync(path.join(home, ".zshrc")));
  assert.deepEqual(fs.readdirSync(temp), []);
  const exportLine = first.stdout.split("\n").find((line) => line.startsWith("  export PATH="));
  assert.ok(exportLine);
  assert.equal(run("/bin/sh", ["-c", exportLine + "\nbambu --version"]).stdout.trim(), version);
  const report = { ok: true, mode: online ? "github-release" : "local-transport", version, host: target,
    sourceFingerprint: sourceFingerprint(), node: diagnosis.node, tools: diagnosis.tools,
    checks: ["no-system-node-npm-brew", "bootstrap-install", "private-runtime-mcp", "quoted-prefix", "printed-path-command", "reinstall", "config-preserved", "shell-profile-preserved", "temp-cleanup"] };
  fs.mkdirSync(path.join(root, "dist"), { recursive: true });
  fs.writeFileSync(path.join(root, "dist", `validation-bootstrap-${online ? "online-" : ""}${target}.json`), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} finally { fs.rmSync(work, { recursive: true, force: true }); }
