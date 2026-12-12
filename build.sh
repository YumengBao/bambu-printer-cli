#!/usr/bin/env bash
# Copyright 2026 ByteDance Ltd.
# SPDX-License-Identifier: Apache-2.0
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo '需要先安装 Node.js 22+（包含 npm），见 build.md。' >&2
  exit 2
fi
node -e 'if (Number(process.versions.node.split(".")[0]) < 22) { console.error("需要 Node.js 22+"); process.exit(2); }'
npm ci --ignore-scripts --no-audit --no-fund
npm run check
npm run build
npm run test:package
if [ "$(uname -s)" != Darwin ]; then
  echo '独立 Mac 包的运行验收需要 macOS；只构建 npm 包请运行 npm run build。' >&2
  exit 2
fi
npm run build:standalone
npm run test:standalone
