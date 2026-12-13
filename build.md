# 从源码构建安装包

## 环境

完整构建和运行验收在 macOS 上执行，需要 Node.js 22+、npm 10+、系统自带的 bash/curl/tar。目标用户使用独立包时无需预装 Node.js/npm。构建无需打印机、访问码、切片软件或后台 MCP 服务。

```bash
git clone https://github.com/YumengBao/bambu-printer-cli.git
cd bambu-printer-cli
./build.sh
```

构建顺序：按 `package-lock.json` 安装 → 语法和回归测试 → npm 打包 → 空 HOME 离线 npm 安装验收 → 构建两个 Mac 架构的独立包 → 当前架构独立安装验收。任一步失败都返回非零，不发布。

第一次构建需要访问 npm 和 Node.js 官方下载站；Node.js 下载缓存位于 `dist/runtime-cache/`，重复使用仍校验 SHA256。运行时版本、官方 URL、校验值唯一来源为 `runtime-lock.json`，不在安装时解析“最新版”。校验失败会中止构建，不会回退到系统 Node.js。

## 产物

`dist/` 包含：

- `yumeng1-bambu-printer-cli-<version>.tgz`：含 MCP 和 SDK 的 npm 包。
- `bambu-cli-<version>-darwin-arm64.tar.gz`：Apple Silicon 独立包。
- `bambu-cli-<version>-darwin-x64.tar.gz`：Intel 独立包。
- 每个包对应的 `.sha256` 校验文件。
- `build-manifest.json`、`standalone-<target>.json`：产物哈希、源码指纹、运行时信息。
- `dependencies.json`：依赖版本、许可证和锁文件完整性信息。
- `validation-npm.json`、`validation-<target>.json`：独立安装验收结果，记录产物哈希、执行主机和运行时。

Mac 独立包内部是 `runtime/bin/node`、`app/`、`bin/bambu`、`install.sh` 和清单。运行时保留 Node.js 原始 LICENSE；不打入 npm、头文件和编译工具。MCP 继续由 CLI 用 `process.execPath` 启动，因此沿用同一份包内 Node.js。

脚本不会覆盖开发者当前已安装的 `bambu` 或打印机配置。安装器将新版本复制到用户目录并离线检查，最后原子替换 `current` 链接；升级保留旧版本与用户配置。同名的非本安装器入口不会被覆盖。

## 单独执行

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check
npm run build
npm run test:package
npm run build:standalone -- --target all
npm run test:standalone
# 在可执行 Intel 二进制的 Mac 上验证 Intel 产物
npm run test:standalone -- --target darwin-x64
```

`build:standalone` 复用已构建并校验的 npm `.tgz`。若源码、构建脚本、测试或文档改变，源码指纹会变化，需先重新运行 `npm run build`，防止混用旧 npm 包和新运行时包。

独立验收以临时 HOME 和只含 macOS 系统命令的 PATH 运行，先确认找不到 node/npm，再执行安装、包内 MCP 握手、初始化、重复安装、冲突保护、升级和回退。升级场景使用临时测试版本，不会发布。只在 Apple Silicon 上借助 Rosetta 运行 Intel 包不能替代 Intel 实机认证；报告记录真实宿主架构。

## 版本和依赖

- `package.json` / `package-lock.json`：包版本与 npm 依赖锁。
- `runtime-lock.json`：随独立包分发的 Node.js 精确版本与各架构校验值。
- `bundleDependencies`：把 MCP、SDK 及传递依赖带入 npm 包，安装不再解析远端依赖。
- `basic-ftp` override 沿用上游要求，保持根项目的显式约束。

变更运行时版本时，从官方指定版本的 SHASUMS256.txt 更新两个架构校验值，重新构建并验收。Node.js 最低 macOS 支持范围应随运行时更新核对；当前见 Node.js v22 的 BUILDING.md。独立包尚未配置产品级 Developer ID 签名或公证，应在面向更广用户分发前完成相关验证，不引导用户绕过系统安全提示。

正式版和 Beta 的发布与权限配置见 [release.md](release.md)。不要提交 `dist/`、`node_modules/`、打印机配置或凭据；产物作为发版附件分发。

## 下载入口验收

根目录 `install.sh` 是联网下载入口，`packaging/install.sh` 是包内离线安装器，两者职责独立。修改下载入口时同步 README、AGENTS.md、docs/agent-install.md 与回归测试。入口和指引均纳入构建源码指纹。

```bash
# 参数、版本解析、架构选择及下载/校验失败分支（使用传输 fixture）
node --test test/bootstrap.test.cjs

# 当前源码构建后，使用本机架构真实独立包验收完整安装；仅替换下载传输
npm run build
npm run build:standalone
npm run test:bootstrap

# 真实 GitHub 下载已发布版本；不发布新版本、不改动当前用户安装
npm run test:bootstrap -- --version 2.2.0-beta.3
```

两种集成验收都使用临时 HOME、只含系统工具的 PATH、带空格和引号的 prefix，验证无系统 Node/npm/Homebrew 时的安装、包内 Node 和 MCP、重复安装、配置保留和临时文件清理。真实下载模式会访问 GitHub，其余安装检查不访问打印机。报告写入 `dist/validation-bootstrap-*.json`。

GitHub build.yml 在 Apple Silicon 与 Intel 原生运行器执行当前产物的入口验收，失败会阻止依赖该构建的 Release 发布。传输 fixture 不替代真实下载验证；终端下载测试也不替代浏览器下载后的 Gatekeeper 验收。

## GitHub 构建

`.github/workflows/build.yml` 先在 Mac 上构建并验收 npm 包，再将同一个 `.tgz` 交给 Apple Silicon 和 Intel 原生运行器分别构建、验收。CI 和 Release 复用此流程，产物间的源码指纹、npm 包哈希和原生安装报告在发布前再次核对。`.github/` 工作流也参与源码指纹。GitHub Release 不会在发布阶段重新打包。
