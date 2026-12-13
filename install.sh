#!/bin/sh
# Copyright 2026 ByteDance Ltd.
# SPDX-License-Identifier: Apache-2.0

# 整个入口先解析为函数，再执行，避免管道下载中断时运行半段安装逻辑。
main() (
  set -eu
  PATH=/usr/bin:/bin:/usr/sbin:/sbin
  export PATH
  umask 077
  repo=https://github.com/YumengBao/bambu-printer-cli
  version=latest
  prefix=${HOME:?HOME is required}/.local
  fail() { printf '安装失败：%s\n' "$*" >&2; exit 1; }
  usage() {
    printf '%s\n' '用法：install.sh [--version latest|X.Y.Z[-beta.N]] [--prefix PATH]' \
      '默认安装最新正式版；Beta 必须显式指定。无需 Node.js/npm/Homebrew。' \
      '只安装并离线检查，不修改 shell 配置或打印机配置，不自动运行 init。'
  }
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --version|--prefix)
        [ "$#" -ge 2 ] && [ -n "$2" ] || fail "$1 缺少参数"
        case "$1" in --version) version=${2#v} ;; --prefix) prefix=$2 ;; esac
        shift 2 ;;
      --help|-h) usage; exit 0 ;;
      *) fail "未知参数：$1（使用 --help 查看用法）" ;;
    esac
  done
  valid_version() {
    case "$1" in ''|*[!0-9a-z.-]*) return 1 ;; esac
    printf '%s\n' "$1" | grep -Eq '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-beta\.(0|[1-9][0-9]*))?$'
  }
  [ "$version" = latest ] || valid_version "$version" || fail '版本格式应为 X.Y.Z 或 X.Y.Z-beta.N'
  [ "$(uname -s)" = Darwin ] || fail '当前安装入口仅支持 macOS'
  arch=$(uname -m)
  # Rosetta 终端仍选择硬件原生 arm64 包。
  if [ "$arch" = x86_64 ] && [ "$(sysctl -in sysctl.proc_translated 2>/dev/null || true)" = 1 ]; then arch=arm64; fi
  case "$arch" in arm64) target=darwin-arm64 ;; x86_64) target=darwin-x64 ;; *) fail "不支持的架构：$arch" ;; esac
  for tool in curl shasum tar awk mktemp; do command -v "$tool" >/dev/null 2>&1 || fail "缺少系统工具：$tool"; done
  case "$prefix" in /*) ;; *) prefix=$(pwd)/$prefix ;; esac
  download() {
    curl --fail --location --proto '=https' --proto-redir '=https' \
      --retry 2 --connect-timeout 20 --max-time 300 --silent --show-error "$@"
  }
  if [ "$version" = latest ]; then
    if ! resolved=$(download --output /dev/null --write-out '%{url_effective}' "$repo/releases/latest"); then
      fail '无法获取最新正式版。请检查网络；若仓库只有 Beta，请查看 Releases 并显式传 --version X.Y.Z-beta.N。'
    fi
    case "$resolved" in "$repo/releases/tag/v"*) version=${resolved##*/v} ;; *) fail 'GitHub 未返回本仓库的正式版本地址' ;; esac
    valid_version "$version" || fail 'GitHub 返回了无效版本'
    case "$version" in *-*) fail 'latest 不能指向 Beta，请显式指定版本' ;; esac
  fi
  name=bambu-cli-$version-$target
  archive=$name.tar.gz
  work=$(mktemp -d "${TMPDIR:-/tmp}/bambu-download.XXXXXX") || fail '无法创建临时目录'
  trap 'rm -rf "$work"' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  cd "$work"
  printf '正在安装 Bambu CLI %s（%s）\n来源：%s/releases/tag/v%s\n' "$version" "$target" "$repo" "$version"
  download --output "$archive.sha256" "$repo/releases/download/v$version/$archive.sha256" || fail '校验文件下载失败，请确认版本已发布并包含此架构的独立包'
  download --output "$archive" "$repo/releases/download/v$version/$archive" || fail '安装包下载失败，未修改已有安装'
  # 不把远端校验文件当作任意路径清单，只接受所选安装包的单条 SHA256。
  expected=$(awk -v file="$archive" 'NF { if (NF != 2 || $2 != file || length($1) != 64 || $1 ~ /[^0-9a-fA-F]/) exit 1; hash=$1; count++ } END { if (count != 1) exit 1; print tolower(hash) }' "$archive.sha256") || fail '校验文件格式或包名不匹配'
  actual=$(shasum -a 256 "$archive")
  [ "${actual%% *}" = "$expected" ] || fail 'SHA256 不匹配，停止安装，未修改已有安装'
  tar -tzf "$archive" > entries.txt || fail '无法读取压缩包'
  awk -v root="$name" '
    { if ($0 != root && index($0, root "/") != 1) exit 1;
      n=split($0, parts, "/"); for (i=1; i<=n; i++) if (parts[i] == "..") exit 1; count++ }
    END { if (!count) exit 1 }
  ' entries.txt || fail '压缩包包含非预期路径'
  tar -xzf "$archive" || fail '解压失败'
  [ -f "$name/install.sh" ] && [ ! -L "$name/install.sh" ] || fail '缺少独立包安装器'
  if ! /bin/sh "$name/install.sh" --prefix "$prefix"; then
    fail '独立包安装未完成。请查看上方诊断；若 macOS 拦截 node，请按 README 的安全提示排查，不要关闭系统安全检查。'
  fi
  installed=$("$prefix/bin/bambu" --version) || fail '安装后无法读取版本'
  [ "$installed" = "$version" ] || fail "安装后版本不匹配：$installed"
  # 不读取用户的旧配置或自定义 MCP 路径，避免离线安装验收影响真实设备。
  env -i HOME="$HOME" PATH="$PATH" "$prefix/bin/bambu" doctor --offline --config "$work/unconfigured.json" || fail '安装后的本地诊断失败'
  printf '\n安装完成：Bambu CLI %s\n命令入口：%s/bin/bambu\n' "$version" "$prefix"
  # %q 非 POSIX；用单引号转义输出可直接复制的路径（包括空格、引号）。
  quoted_prefix=$(printf '%s' "$prefix" | sed "s/'/'\\\\''/g")
  printf "\n当前终端启用：\n  export PATH='%s/bin':\"\$PATH\"\n" "$quoted_prefix"
  printf "首次配置（在本机交互终端运行）：\n  '%s/bin/bambu' init\n" "$quoted_prefix"
  printf '%s\n' '如需持久生效，将上述 PATH 设置加入 ~/.zshrc。Studio local_bash 可直接使用上面的完整命令路径。'
)

main "$@"
