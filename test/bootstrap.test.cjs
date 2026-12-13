// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync, execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const root = path.resolve(__dirname, "..");
const script = fs.readFileSync(path.join(root, "install.sh"), "utf8");

function fixture(t, { version = "3.0.0", target = "darwin-arm64", wrongRoot = false, installFails = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-bootstrap-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const home = path.join(dir, "home with spaces");
  const downloads = path.join(dir, "downloads");
  const temp = path.join(dir, "temp");
  for (const p of [home, downloads, temp]) fs.mkdirSync(p);
  const name = `bambu-cli-${version}-${target}`;
  const bundle = path.join(dir, wrongRoot ? "unexpected-root" : name);
  fs.mkdirSync(bundle);
  fs.writeFileSync(path.join(bundle, "install.sh"), `#!/bin/sh
set -eu
${installFails ? "exit 2" : ""}
[ "$1" = --prefix ]
mkdir -p "$2/bin"
cp "$(dirname "$0")/bambu" "$2/bin/bambu"
chmod +x "$2/bin/bambu"
`);
  fs.writeFileSync(path.join(bundle, "bambu"), `#!/bin/sh
case "$1" in --version) echo '${version}' ;; doctor) echo offline-ok ;; *) exit 1 ;; esac
`);
  const archive = path.join(downloads, name + ".tar.gz");
  execFileSync("tar", ["-czf", archive, "-C", dir, path.basename(bundle)], { env: { ...process.env, COPYFILE_DISABLE: "1" } });
  fs.writeFileSync(archive + ".sha256", `${createHash("sha256").update(fs.readFileSync(archive)).digest("hex")}  ${path.basename(archive)}\n`);
  const log = path.join(dir, "fetch.log");
  function run(args = [], env = {}) {
    const prelude = `uname() { case "$1" in -s) printf '%s\\n' "$TEST_OS" ;; -m) printf '%s\\n' "$TEST_ARCH" ;; esac; }
sysctl() { printf '%s\\n' "$TEST_TRANSLATED"; }
curl() { "$TEST_NODE" "$TEST_FETCH" "$@"; }
`;
    return spawnSync("/bin/sh", ["-s", "--", ...args], {
      input: prelude + script, cwd: dir, encoding: "utf8", timeout: 15000,
      env: { HOME: home, TMPDIR: temp, PATH: "/usr/bin:/bin:/usr/sbin:/sbin", TEST_OS: "Darwin", TEST_ARCH: "arm64", TEST_TRANSLATED: "0",
        TEST_NODE: process.execPath, TEST_FETCH: path.join(__dirname, "fixtures/bootstrap-fetch.cjs"), FETCH_LOG: log, FETCH_DIR: downloads, ...env },
    });
  }
  return { run, home, archive, downloads, temp, log };
}
function succeeded(result) { assert.ifError(result.error); assert.equal(result.status, 0, result.stdout + result.stderr); }
function failed(result, message) { assert.ifError(result.error); assert.notEqual(result.status, 0); assert.match(result.stderr, message); }

test("latest resolves once, installs without shell changes, and cleans up", (t) => {
  const f = fixture(t);
  succeeded(f.run());
  assert.match(fs.readFileSync(f.log, "utf8"), /releases\/latest/);
  assert.equal(fs.readFileSync(f.log, "utf8").trim().split("\n").length, 3);
  assert.ok(fs.existsSync(path.join(f.home, ".local/bin/bambu")));
  assert.ok(!fs.existsSync(path.join(f.home, ".zshrc")));
  assert.deepEqual(fs.readdirSync(f.temp), []);
});
test("explicit beta skips latest and supports a quoted custom prefix", (t) => {
  const f = fixture(t, { version: "2.2.0-beta.3" });
  const prefix = path.join(f.home, "custom user's prefix");
  const result = f.run(["--version", "v2.2.0-beta.3", "--prefix", prefix]);
  succeeded(result);
  assert.doesNotMatch(fs.readFileSync(f.log, "utf8"), /releases\/latest/);
  const exportLine = result.stdout.split("\n").find((line) => line.startsWith("  export PATH="));
  const checked = spawnSync("/bin/sh", ["-c", exportLine + "\nbambu --version"], { encoding: "utf8" });
  succeeded(checked);
  assert.equal(checked.stdout.trim(), "2.2.0-beta.3");
});
test("native Intel and Rosetta select the proper artifact", (t) => {
  const intel = fixture(t, { target: "darwin-x64" });
  succeeded(intel.run([], { TEST_ARCH: "x86_64" }));
  const rosetta = fixture(t);
  succeeded(rosetta.run([], { TEST_ARCH: "x86_64", TEST_TRANSLATED: "1" }));
});
test("no stable release never silently installs beta", (t) => {
  const f = fixture(t);
  failed(f.run([], { FETCH_FAIL: "latest" }), /显式传 --version/);
  failed(f.run([], { LATEST_URL: "https://github.com/YumengBao/bambu-printer-cli/releases/tag/v3.0.0-beta.1" }), /latest 不能指向 Beta/);
  failed(f.run([], { LATEST_URL: "https://other.example/releases/tag/v3.0.0" }), /本仓库/);
  assert.ok(!fs.existsSync(path.join(f.home, ".local")));
});
test("invalid arguments, version injection and unsupported platforms fail before downloading", (t) => {
  const f = fixture(t);
  for (const args of [["--version"], ["--bad"], ["--version", "3.0.0\n../../x"], ["--version", "3.0.0;touch x"], ["--version", "03.0.0"]]) {
    failed(f.run(args), /参数|版本/);
  }
  failed(f.run([], { TEST_OS: "Linux" }), /仅支持 macOS/);
  failed(f.run([], { TEST_ARCH: "ppc" }), /不支持的架构/);
  assert.ok(!fs.existsSync(f.log));
});
test("hash mismatch leaves an existing installation untouched", (t) => {
  const f = fixture(t);
  const entry = path.join(f.home, ".local/bin/bambu");
  fs.mkdirSync(path.dirname(entry), { recursive: true });
  fs.writeFileSync(entry, "old command");
  fs.appendFileSync(f.archive, "corrupted");
  failed(f.run(), /SHA256 不匹配/);
  assert.equal(fs.readFileSync(entry, "utf8"), "old command");
  assert.deepEqual(fs.readdirSync(f.temp), []);
});
test("checksum must contain exactly the expected filename", (t) => {
  const f = fixture(t);
  for (const data of [`${"a".repeat(64)}  /etc/passwd\n`, `${"a".repeat(64)}  ${path.basename(f.archive)}\n${"a".repeat(64)}  ${path.basename(f.archive)}\n`, "bad checksum\n"]) {
    fs.writeFileSync(f.archive + ".sha256", data);
    failed(f.run(), /校验文件格式或包名不匹配/);
  }
  assert.ok(!fs.existsSync(path.join(f.home, ".local")));
});
test("failed download and wrong archive root never run the installer", (t) => {
  const f = fixture(t);
  failed(f.run([], { FETCH_FAIL: "archive" }), /下载失败/);
  const wrong = fixture(t, { wrongRoot: true });
  failed(wrong.run(), /非预期路径/);
  assert.ok(!fs.existsSync(path.join(wrong.home, ".local")));
  assert.deepEqual(fs.readdirSync(f.temp), []);
});
test("installer failure is propagated with no success message", (t) => {
  const f = fixture(t, { installFails: true });
  const result = f.run();
  failed(result, /独立包安装未完成/);
  assert.doesNotMatch(result.stdout, /安装完成/);
});
