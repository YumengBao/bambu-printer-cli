#!/bin/sh
# Copyright 2026 ByteDance Ltd.
# SPDX-License-Identifier: Apache-2.0
set -eu
PATH=/usr/bin:/bin:/usr/sbin:/sbin
export PATH
unset NODE_OPTIONS NODE_PATH
prefix=${HOME:?HOME is required}/.local
case $# in
  0) ;;
  1) if [ "$1" = "--help" ]; then printf '%s\n' '用法：./install.sh [--prefix PATH]（默认 $HOME/.local）'; exit 0; else echo '参数错误，使用 --help 查看用法。' >&2; exit 1; fi ;;
  2) if [ "$1" = "--prefix" ] && [ -n "$2" ]; then prefix=$2; else echo '需要 --prefix PATH。' >&2; exit 1; fi ;;
  *) echo '参数错误，使用 --help 查看用法。' >&2; exit 1 ;;
esac
source_dir=$(CDPATH= cd -P "$(dirname "$0")" && pwd)
if [ "$(uname -s)" != Darwin ]; then echo '此安装包仅支持 macOS。' >&2; exit 2; fi
node=$source_dir/runtime/bin/node
if ! "$node" --version >/dev/null 2>&1; then
  echo '包内 Node.js 无法运行；请确认下载了适配本机架构和 macOS 版本的包。' >&2
  exit 2
fi
# 使用包内运行时校验来源清单；后续路径只接受受约束的版本和架构。
release_name=$("$node" - "$source_dir" <<'JS'
const fs = require('node:fs');
const path = require('node:path');
const root = process.argv[2];
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'standalone-manifest.json')));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'app/package.json')));
if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(manifest.version) || pkg.version !== manifest.version ||
    manifest.target !== `${process.platform}-${process.arch}` || manifest.node !== process.versions.node) {
  throw new Error('安装包版本、架构或运行时清单不一致');
}
process.stdout.write(`${manifest.version}-${manifest.target}`);
JS
)
mkdir -p "$prefix"
prefix=$(CDPATH= cd -P "$prefix" && pwd)
case "$prefix/" in "$source_dir/"*) echo '安装目录不能位于解压目录内。' >&2; exit 2 ;; esac
base=$prefix/lib/bambu-cli
entry=$prefix/bin/bambu
entry_target=../lib/bambu-cli/current/bin/bambu
if [ -e "$entry" ] || [ -L "$entry" ]; then
  if [ ! -L "$entry" ] || [ "$(readlink "$entry")" != "$entry_target" ]; then
    echo "入口已存在且不属于本安装器：$entry。请改用 --prefix 或先自行备份旧入口。" >&2
    exit 2
  fi
fi
mkdir -p "$base" "$prefix/bin"
if ! mkdir "$base/.install-lock" 2>/dev/null; then
  echo "另一个安装正在进行，或上次安装被强制终止留下锁：$base/.install-lock" >&2
  exit 2
fi
stage=
link_stage=
created_entry=false
finished=false
cleanup() {
  if [ -n "$stage" ]; then rm -rf "$stage"; fi
  if [ -n "$link_stage" ]; then rm -f "$link_stage"; fi
  if [ "$created_entry" = true ] && [ "$finished" = false ]; then rm -f "$entry"; fi
  rmdir "$base/.install-lock"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
if [ -e "$base/current" ] && [ ! -L "$base/current" ]; then
  echo 'current 已存在且不是安装器管理的软链接，停止安装。' >&2
  exit 2
fi
release=$base/$release_name
if [ -e "$release" ] || [ -L "$release" ]; then
  if [ -L "$release" ] || ! diff -qr "$source_dir" "$release" >/dev/null; then
    echo "相同版本的安装目录内容不同：$release。请使用新版本或检查已有安装。" >&2
    exit 2
  fi
else
  stage=$(mktemp -d "$base/.stage.XXXXXX")
  cp -R "$source_dir/." "$stage/"
  env -i HOME="$HOME" PATH="$PATH" "$stage/bin/bambu" doctor --offline --config "$base/.install-lock/unconfigured.json" >/dev/null
  mv "$stage" "$release"
  stage=
fi
# 激活前验证完整安装；网络不可达的打印机不会影响此离线检查。
env -i HOME="$HOME" PATH="$PATH" "$release/bin/bambu" doctor --offline --config "$base/.install-lock/unconfigured.json" >/dev/null
if [ ! -L "$entry" ]; then
  ln -s "$entry_target" "$entry"
  created_entry=true
fi
link_stage=$base/.current.$$
ln -s "$release_name" "$link_stage"
# rename 替换链接本身，避免 mv 跟随指向目录的 current 链接。
"$node" -e 'require("node:fs").renameSync(process.argv[1], process.argv[2])' "$link_stage" "$base/current"
link_stage=
finished=true
printf '已安装 Bambu CLI：%s\n' "$entry"
printf '首次配置："%s" init\n' "$entry"
printf '如找不到 bambu 命令，请将此目录加入 PATH：%s/bin\n' "$prefix"
