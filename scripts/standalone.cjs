// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { sourceFingerprint, sha256File } = require("./build.cjs");
const root = path.resolve(__dirname, "..");

function validateRuntime(lock, target) {
  const runtime = lock.targets?.[target];
  if (!/^22\.\d+\.\d+$/.test(lock.version) || !["darwin-arm64", "darwin-x64"].includes(target) || !runtime) throw new Error("无效的运行时版本或目标架构");
  const filename = `node-v${lock.version}-${target}.tar.gz`;
  if (runtime.url !== `https://nodejs.org/dist/v${lock.version}/${filename}` || !/^[a-f0-9]{64}$/.test(runtime.sha256)) throw new Error("运行时下载地址或 SHA256 不合法");
  return { ...runtime, filename };
}
function verifyHash(file, hash) {
  if (sha256File(file) !== hash) throw new Error("SHA256 校验失败：" + path.basename(file));
}
function targetsFromArgs(args) {
  if (!args.length || (args.length === 2 && args[0] === "--target" && args[1] === "all")) return ["darwin-arm64", "darwin-x64"];
  if (args.length === 2 && args[0] === "--target" && ["darwin-arm64", "darwin-x64"].includes(args[1])) return [args[1]];
  throw new Error("用法：npm run build:standalone -- [--target all|darwin-arm64|darwin-x64]");
}
function buildStandalone(targets) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json")));
  const lock = JSON.parse(fs.readFileSync(path.join(root, "runtime-lock.json")));
  const dist = path.join(root, "dist");
  const npm = JSON.parse(fs.readFileSync(path.join(dist, "build-manifest.json")));
  if (npm.version !== pkg.version || npm.sourceFingerprint !== sourceFingerprint() || path.basename(npm.artifact) !== npm.artifact) throw new Error("npm 产物已过期；请先重新构建 npm 包");
  const npmFile = path.join(dist, npm.artifact);
  verifyHash(npmFile, npm.sha256);
  const cache = path.join(dist, "runtime-cache");
  fs.mkdirSync(cache, { recursive: true });
  for (const target of targets) {
    const runtime = validateRuntime(lock, target);
    const download = path.join(cache, runtime.filename);
    if (!fs.existsSync(download)) {
      const temp = download + ".part";
      try {
        execFileSync("curl", ["--fail", "--location", "--proto", "=https", "--proto-redir", "=https", "--retry", "2", "--connect-timeout", "20", "--max-time", "180", "--silent", "--show-error", "--output", temp, runtime.url], { stdio: "inherit" });
        verifyHash(temp, runtime.sha256);
        fs.renameSync(temp, download);
      } finally { fs.rmSync(temp, { force: true }); }
    }
    verifyHash(download, runtime.sha256);
    const stage = fs.mkdtempSync(path.join(dist, ".standalone-"));
    const name = `bambu-cli-${pkg.version}-${target}`;
    try {
      const bundle = path.join(stage, name);
      fs.mkdirSync(bundle);
      execFileSync("tar", ["-xzf", npmFile, "-C", bundle]);
      fs.renameSync(path.join(bundle, "package"), path.join(bundle, "app"));
      // 仅分发运行所需的 node 和许可证；终端用户不需要 npm、头文件和编译工具。
      const extracted = path.join(stage, "node");
      fs.mkdirSync(extracted);
      execFileSync("tar", ["-xzf", download, "-C", extracted, "--strip-components=1"]);
      fs.mkdirSync(path.join(bundle, "runtime/bin"), { recursive: true });
      fs.copyFileSync(path.join(extracted, "bin/node"), path.join(bundle, "runtime/bin/node"));
      fs.chmodSync(path.join(bundle, "runtime/bin/node"), 0o755);
      fs.copyFileSync(path.join(extracted, "LICENSE"), path.join(bundle, "runtime/LICENSE"));
      fs.mkdirSync(path.join(bundle, "bin"));
      fs.copyFileSync(path.join(root, "packaging/bambu"), path.join(bundle, "bin/bambu"));
      fs.copyFileSync(path.join(root, "packaging/install.sh"), path.join(bundle, "install.sh"));
      fs.chmodSync(path.join(bundle, "bin/bambu"), 0o755);
      fs.chmodSync(path.join(bundle, "install.sh"), 0o755);
      for (const file of ["README.md", "build.md", "release.md", "CHANGELOG.md", "LICENSE", "THIRD_PARTY_NOTICES.md"]) fs.copyFileSync(path.join(root, file), path.join(bundle, file));
      const metadata = { name: pkg.name, version: pkg.version, target, node: lock.version,
        runtimeUrl: runtime.url, runtimeSha256: runtime.sha256, npmArtifact: npm.artifact, npmSha256: npm.sha256,
        sourceFingerprint: npm.sourceFingerprint };
      fs.writeFileSync(path.join(bundle, "standalone-manifest.json"), JSON.stringify(metadata, null, 2) + "\n");
      const artifact = name + ".tar.gz";
      execFileSync("tar", ["-czf", path.join(dist, artifact), "-C", stage, name], { env: { ...process.env, COPYFILE_DISABLE: "1" } });
      const sha256 = sha256File(path.join(dist, artifact));
      fs.writeFileSync(path.join(dist, artifact + ".sha256"), `${sha256}  ${artifact}\n`);
      fs.writeFileSync(path.join(dist, `standalone-${target}.json`), JSON.stringify({ ...metadata, artifact, sha256 }, null, 2) + "\n");
      console.log(`已构建 ${artifact}（Node.js ${lock.version}，SHA256 ${sha256}）`);
    } finally { fs.rmSync(stage, { recursive: true, force: true }); }
  }
}
if (require.main === module) {
  try { buildStandalone(targetsFromArgs(process.argv.slice(2))); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { validateRuntime, verifyHash, targetsFromArgs };
