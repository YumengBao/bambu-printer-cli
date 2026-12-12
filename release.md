# GitHub Release 与 npm 发布

## 三种产物与两个通道

每个版本提供同一个 npm `.tgz`、Apple Silicon `darwin-arm64.tar.gz`、Intel `darwin-x64.tar.gz`，以及 SHA256、运行时锁与安装验证报告。npm `.tgz` 需要用户预装 Node.js 22+ 和 npm 10+；两个独立包自带运行时。

| 通道 | 包版本 | Git Tag | GitHub Release | 未来 npm dist-tag |
| --- | --- | --- | --- | --- |
| 正式版 | X.Y.Z | vX.Y.Z | 正式发布、latest | latest |
| Beta | X.Y.Z-beta.N | vX.Y.Z-beta.N | prerelease，不覆盖 latest | beta |

包版本、package-lock.json 两处版本与 Tag 必须一致。正式版提交必须已包含在远端 main。Beta 转正式版需更新版本并重新验收。

## 仓库配置

- GitHub 仓库：`YumengBao/bambu-printer-cli`，默认分支 main。
- 开启 Actions，允许本仓库使用工作流引用的官方 `actions/*`。工作流引用固定提交 SHA。
- 默认工作流只有 `contents: read`；Release 的 publish 作业单独请求 `contents: write`。无需将整个仓库的默认 token 权限改为可写。
- 发布只用 GitHub 自动提供的 `GITHUB_TOKEN`，不需要 PAT、GitHub Secret 或本地 gh 登录。
- CI 使用 `macos-15`（Apple Silicon）与 `macos-15-intel`（Intel）。运行时从 `runtime-lock.json` 读取；发布前检查宿主架构与目标一致。
- 当前不执行 npm registry 发布，因此无需 NPM_TOKEN，npm 名称与 scope 权限后续配置。

## 发布步骤

1. 修改版本，例如 `npm version 2.2.0-beta.3 --no-git-tag-version`，同步 CHANGELOG。
2. 执行 `./build.sh` 完成本地验收后提交，推送到 main 或测试分支；确认 GitHub CI 两个原生架构验收通过。
3. 对通过检查的提交创建并推送版本 Tag：

```bash
git tag -a v2.2.0-beta.3 -m 'Release 2.2.0-beta.3'
git push origin v2.2.0-beta.3
```

Tag 触发 `.github/workflows/release.yml`。流程先校验版本与提交，再调用 build.yml 构建 npm 包并离线安装验收，将同一 npm 包交给两个 Mac 原生运行器构建与验收独立包。三种包、源码指纹、依赖版本、运行时哈希和报告一致后创建 Release 草稿，上传附件，核对 GitHub 返回的附件 SHA256，再公开 Release。

发布任务串行运行，任一步失败都不会公开未完成的 Release。失败后可在 Actions 重跑，或从 main 手动运行 Release 工作流并填写已有 Tag。允许更新未公开草稿；已公开版本的附件不覆盖，修复需发布新版本。不要移动已发布 Tag。

下载地址：[GitHub Releases](https://github.com/YumengBao/bambu-printer-cli/releases)。下载同一版本的附件后执行 `shasum -a 256 -c SHA256SUMS`；只下载部分附件时使用对应包的 `.sha256`。

## 本地演练与证据

```bash
npm run release:check -- --tag v2.2.0-beta.3
npm run release -- --tag v2.2.0-beta.3 --dry-run
```

本地演练不创建 Tag、不上传附件、不发布 npm。完整演练在 macOS 上构建三个包并验收当前架构。其他目标需对应环境验收；本地 Rosetta 测试不能代替 GitHub Release 要求的原生 Intel 验收。

`npm run release:verify` 校验已经汇总到 dist 的三种产物和所有安装报告，默认强制两个原生宿主。真实 Release 上传由 `npm run release:github -- --tag <tag>` 完成，仅在具备 GitHub token 的流水线环境运行。

## 后续启用 npm registry

当前包名 `@agentkit/bambu-cli` 仅沿用本地包元数据，尚未确认发布权限，也没有配置自动发布。

先确定有权限的包名，同步 package.json、package-lock.json、README 和版本号。完成 npm 首次包创建/发布后，可在 npm 的包设置中添加 GitHub Trusted Publisher，绑定本仓库和实际执行 npm publish 的工作流文件，再增加带 `id-token: write` 的发布作业。具体要求见 [npm 官方 Trusted Publisher 文档](https://docs.npmjs.com/trusted-publishers/)。使用可信发布时无需长期 NPM_TOKEN；首次发布及所选授权方式以 npm 账号实际配置为准。

仓库现有 `npm run release -- --tag <tag>` 是独立 npm 发布入口，真实执行需要 npm 权限；它不会被当前 GitHub Release 工作流调用。它会重新构建验收，显式选择 latest/beta 并检查 registry 完整性。不要在 npm 权限未准备好时把它当作 GitHub Release 命令。

## 升级与回退

独立包运行目标版本 install.sh，旧版本目录与用户配置保留；回退运行旧目录里的安装器，自定义目录继续传入相同的 `--prefix`。npm 本地包用户安装目标 `.tgz`。同一 prefix 的 bambu 入口若属于其他安装方式，安装器拒绝覆盖。

产品级 Developer ID 签名、公证及实机打印验收不属于当前自动发布流程；具体覆盖范围见 VALIDATION.md。
