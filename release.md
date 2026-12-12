# GitHub Release 与 npm 发布

## 三种产物与两个通道

每个版本提供同一个 npm `.tgz`、Apple Silicon `darwin-arm64.tar.gz`、Intel `darwin-x64.tar.gz`，以及 SHA256、运行时锁与安装验证报告。npm 包名为 `@yumeng1/bambu-printer-cli`，命令仍为 `bambu`。npm 安装需要用户预装 Node.js 22+ 和 npm 10+；两个独立包自带运行时。

| 通道 | 包版本 | Git Tag | GitHub Release | npm dist-tag |
| --- | --- | --- | --- | --- |
| 正式版 | X.Y.Z | vX.Y.Z | 正式发布、latest | latest |
| Beta | X.Y.Z-beta.N | vX.Y.Z-beta.N | prerelease，不覆盖 latest | beta |

包名、版本与 package-lock.json 必须一致，Tag 必须对应当前版本。正式版提交必须已包含在远端 main。Beta 转正式版需更新版本并重新验收；仅发布 Beta 时使用 `@beta` 安装。

## 首次配置 npm

维护者需要 npm 账号 `yumeng1` 的发布权限；先完成邮箱验证和账号的双因素认证。包首次创建需要维护者登录，之后的 GitHub 发布使用 OIDC，无需长期 NPM_TOKEN。

1. 测试通过并提交后，使用 `npm login --auth-type=web --registry=https://registry.npmjs.org/` 登录，在浏览器完成认证。用 `npm whoami --registry=https://registry.npmjs.org/` 确认用户名。
2. 首次包不存在时，发布已验收的真实 Beta `.tgz`，显式指定 `--access public --tag beta --ignore-scripts --registry=https://registry.npmjs.org/`。不要使用空包占位，不重复使用已发布版本号。
3. 在 npm 包 Settings → Trusted Publisher 中添加 GitHub Actions，填写下表；授权前核对仓库和工作流。
4. 用下一个 Beta 版本验证 GitHub OIDC 的实际发布。对已经存在的相同版本重跑只会核对内容，不能作为首次 OIDC 发布成功的证据。

| 配置项 | 值 |
| --- | --- |
| Organization or user | `YumengBao` |
| Repository | `bambu-printer-cli` |
| Workflow filename | `release.yml` |
| Environment name | 留空（发布作业未使用 environment） |
| Allowed actions | `npm publish` 和 `npm dist-tag` |

`npm dist-tag` 仅用于相同内容版本已存在、但通道指针尚未更新时的恢复。发布脚本拒绝通道回退和同版本不同内容。可信发布配置说明及最低 CLI 要求见 [npm 官方文档](https://docs.npmjs.com/trusted-publishers/)。工作流固定发布用 npm 版本，构建及用户安装的最低 npm 要求不变。

## 仓库配置与发布步骤

GitHub 仓库为 `YumengBao/bambu-printer-cli`。Actions 使用固定 SHA 的官方 actions。默认只有 `contents: read`；GitHub Release 作业单独请求 `contents: write`，npm 作业单独请求 `id-token: write`。不要配置 NPM_TOKEN 或 NODE_AUTH_TOKEN；npm 会使用 GitHub 的 OIDC 身份。GitHub Release 使用自动提供的 GITHUB_TOKEN。

1. 更新 package.json、package-lock.json 和 CHANGELOG，例如 `npm version 2.2.0-beta.4 --no-git-tag-version`。
2. 执行 `./build.sh` 完成本地验收后提交，推送分支，确认 CI 两个 Mac 原生架构验收通过。
3. 对通过检查的提交创建并推送版本 Tag：

```bash
git tag -a v2.2.0-beta.4 -m 'Release 2.2.0-beta.4'
git push origin v2.2.0-beta.4
```

Tag 触发 `.github/workflows/release.yml`：校验版本与提交 → build.yml 构建并离线验收 npm 包 → 两个 Mac 原生运行器使用同一 npm 包构建、验收独立包 → 分别发布 GitHub Release 和 npm。两个发布作业都依赖全部测试成功；npm 作业执行 `node scripts/release.cjs --tag <tag> --prebuilt`，核对源码指纹、三种包的哈希与原生安装报告后上传原始 `.tgz`，不重新构建。

GitHub Release 和 npm 是两个独立发布目标，不具备跨平台事务：一个目标失败时，另一个可能已成功。应查看两个作业的状态。工作流串行，避免并行发布回退通道。失败后优先在 Actions 选择 **Re-run failed jobs**，复用同一次运行的已验收产物；不要重跑已经公开的 GitHub Release 作业。

npm 重试会核对远端完整性：相同版本、相同内容和通道则跳过上传；相同内容但通道尚未更新时补写 dist-tag；不同内容或更高版本通道则拒绝。GitHub 仅允许更新草稿，已公开附件不覆盖。修复产物必须使用新版本，禁止移动已发布 Tag。构建产物过期时发布新版本，不能伪造验收报告。

## 演练与证据

```bash
npm run release:check -- --tag v2.2.0-beta.4
npm run release -- --tag v2.2.0-beta.4 --dry-run
```

本地演练不创建 Tag、不上传附件、不发布 npm。在 macOS 上构建三个包并验收当前架构。Rosetta 测试不能替代 GitHub 发布要求的原生 Intel 验收。

`npm run release:verify` 校验汇总到 dist 的三种产物与安装报告，强制两个原生宿主。CI 的 `--prebuilt --dry-run` 也执行这项校验。首次发布需要账号登录，自动发布需要 npm 包的可信发布绑定；配置和真实验收结果见 VALIDATION.md，不以单元测试替代 OIDC 云端发布证据。

下载地址：[GitHub Releases](https://github.com/YumengBao/bambu-printer-cli/releases)。下载同一版本附件后执行 `shasum -a 256 -c SHA256SUMS`；只下载部分附件时使用对应包的 `.sha256`。

## 升级与回退

独立包运行目标版本 install.sh，旧版本目录与用户配置保留；回退运行旧版本目录里的安装器，自定义目录继续传入同样的 `--prefix`。npm 用户安装指定版本或本地 `.tgz`。同一 prefix 的 bambu 入口若属于其他安装方式，安装器拒绝覆盖。

产品级 Developer ID 签名、公证及实机打印验收不属于当前自动发布流程；具体覆盖范围见 VALIDATION.md。
