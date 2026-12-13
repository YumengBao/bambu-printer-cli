// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const root = path.resolve(__dirname, "..");
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}
function sourceFingerprint() {
  const directories = ["src", "bin", "scripts", "packaging", "test", ".github", "docs"];
  const files = directories.flatMap((dir) => walk(path.join(root, dir)));
  for (const name of ["package.json", "package-lock.json", "runtime-lock.json", "build.sh", "install.sh", "AGENTS.md", ".npmrc", "README.md", "build.md", "release.md", "CHANGELOG.md", "THIRD_PARTY_NOTICES.md", "LICENSE"]) {
    const file = path.join(root, name);
    if (fs.existsSync(file)) files.push(file);
  }
  const hash = createHash("sha256");
  for (const file of files.sort()) hash.update(path.relative(root, file)).update("\0").update(fs.readFileSync(file)).update("\0");
  return hash.digest("hex");
}
function build() {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json")));
  const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json")));
  const dist = path.join(root, "dist");
  fs.mkdirSync(dist, { recursive: true });
  for (const file of [...walk(path.join(root, "src")), ...walk(path.join(root, "bin"))]) {
    if (file.endsWith(".cjs")) execFileSync(process.execPath, ["--check", file]);
  }
  if (pkg.name !== lock.name || pkg.name !== lock.packages[""].name || pkg.version !== lock.version || JSON.stringify(pkg.dependencies) !== JSON.stringify(lock.packages[""].dependencies)) {
    throw new Error("package.json 与 package-lock.json 不一致；请更新依赖锁后重建");
  }
  // bundled 依赖的上游范围与根 override 不同，直接对照锁文件校验实际安装版本。
  for (const [location, expected] of Object.entries(lock.packages)) {
    if (!location) continue;
    const installed = JSON.parse(fs.readFileSync(path.join(root, location, "package.json"), "utf8"));
    if (installed.version !== expected.version) throw new Error("依赖版本与锁文件不一致：" + location);
  }
  const [packed] = JSON.parse(execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", dist], { cwd: root, encoding: "utf8" }));
  for (const required of ["bin/bambu.cjs", "src/init.cjs", "node_modules/bambu-mcp/dist/index.js", "node_modules/@modelcontextprotocol/sdk/dist/cjs/client/index.js"]) {
    if (!packed.files.some((file) => file.path === required)) throw new Error("安装包缺少 " + required);
  }
  for (const file of packed.files) {
    if (!file.path.startsWith("node_modules/") && !/^(bin\/|src\/|package\.json$|README\.md$|build\.md$|release\.md$|CHANGELOG\.md$|THIRD_PARTY_NOTICES\.md$|LICENSE$)/.test(file.path)) {
      throw new Error("包中存在非预期文件：" + file.path);
    }
  }
  const artifact = path.join(dist, packed.filename);
  const sha256 = createHash("sha256").update(fs.readFileSync(artifact)).digest("hex");
  fs.writeFileSync(artifact + ".sha256", sha256 + "  " + packed.filename + "\n");
  const dependencies = Object.entries(lock.packages).filter(([name]) => name).map(([location, info]) => ({
    location, version: info.version, license: info.license || null, integrity: info.integrity || null,
  }));
  fs.writeFileSync(path.join(dist, "dependencies.json"), JSON.stringify({ name: pkg.name, version: pkg.version, dependencies }, null, 2) + "\n");
  fs.writeFileSync(path.join(dist, "build-manifest.json"), JSON.stringify({ name: pkg.name, version: pkg.version,
    artifact: packed.filename, sha256, sourceFingerprint: sourceFingerprint(), node: process.version, platform: process.platform, arch: process.arch,
    bundled: packed.bundled, size: packed.size }, null, 2) + "\n");
  console.log("已构建：" + artifact + "（" + (packed.size / 1024 / 1024).toFixed(1) + " MB）");
  console.log("SHA256：" + sha256);
}
if (require.main === module) build();
module.exports = { sourceFingerprint, sha256File };
