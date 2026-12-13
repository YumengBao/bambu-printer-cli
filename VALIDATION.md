# 一条命令安装入口验证（2026-12-13）

- 本地 macOS arm64 执行 `npm run check`，39 项测试通过，包含版本解析、Intel/Rosetta 架构选择、无正式版、下载失败、校验失败、异常包路径和安装器失败分支。
- 执行 `npm run build`、`npm run test:package`、`npm run build:standalone`、`npm run test:standalone`、`npm run test:bootstrap` 全部通过；两个架构构建成功，本地真实运行验收为 arm64。
- 执行 `npm run test:bootstrap -- --version 2.2.0-beta.3`，真实访问 GitHub Release、下载并校验公开独立包。在临时 HOME 和仅含系统工具的 PATH 下，确认无系统 Node/npm/Homebrew，安装及重复安装成功；包内 Node.js 22.24.0 启动 MCP，发现 22 个工具。
- 两种入口集成验收都验证了带空格与单引号的自定义 prefix、输出的 PATH 命令、用户配置保留、shell 配置不变、临时目录清理。未修改真实用户的 bambu 入口与打印机配置。
- 源码指纹：`4784d9020bb9661f253bd9cfdf91ffe9a3dba36cd2515913513c547ccf38f1c4`。详细本地报告为 dist/validation-bootstrap-darwin-arm64.json 和 dist/validation-bootstrap-online-darwin-arm64.json（不入库）。
- build.yml 已将当前产物的下载入口验收加入 arm64/x64 原生作业；云端结果以对应提交的 [GitHub Actions](https://github.com/YumengBao/bambu-printer-cli/actions) 为准。本地架构模拟单测不算 Intel 原生验收。
- 此验证不包含另一台 M3 Pro 实机复测、浏览器下载后的 Gatekeeper 放行、Apple 公证或真实打印机控制。没有创建新 Tag 或发布新的 CLI 安装包；入口可复用已公开版本。

---

# npm 自动发布准备验证：2.2.0-beta.4（2026-12-12）

- 包名改为 `@yumeng1/bambu-printer-cli`，命令仍为 `bambu`；新增 GitHub OIDC 发布作业，使用双架构验收后的同一 `.tgz`，不重新打包。
- 提交前在 macOS arm64、Node.js 22.24.0、npm 10.9.2 下执行 `./build.sh`，30 项测试、npm 空 HOME/空缓存离线安装、真实包内 MCP 握手、两个架构打包及 arm64 安装验收通过。
- x64 完整安装验收在 Rosetta 下通过；升级回退、配置权限与保留、冲突保护均覆盖。该报告不替代原生 Intel 验收；默认发布校验器已验证会拒绝该报告。
- actionlint、脚本语法、版本/锁文件包名校验和 git diff 检查通过。三种产物校验通过（仅本地诊断显式允许 Rosetta）。
- npm 11.21.3 对同一 `.tgz` 的 `publish --dry-run --access public --tag beta` 通过，SHA512 完整性与源文件一致。演练未上传到 registry。
- 提交时 npm 首次登录、包创建、Trusted Publisher 绑定及真实 OIDC 发布仍待完成。GitHub 原生 CI 状态以对应提交的 Actions 为准，不将本地测试等同于云端发布成功。未执行实机打印。

| 本地候选产物 | SHA256 |
| --- | --- |
| `yumeng1-bambu-printer-cli-2.2.0-beta.4.tgz` | `b3284814108b566d4405c9332049310644fb5b10a35772eea00548da56773ab9` |
| `bambu-cli-2.2.0-beta.4-darwin-arm64.tar.gz` | `44fb49ff94dbe25a8f5b244b0783dc69e977084a1e9297b8b49de8ae0997279f` |
| `bambu-cli-2.2.0-beta.4-darwin-x64.tar.gz` | `93df715f7699da778810a4347a374b204334749855b36814dd32218bf4ab0330` |

源码指纹：`9770b7a5fcfa70f315c85f83ee97e129a9a25300cf19aa382afb106c5915c161`。

---

# GitHub 发布修复验证：2.2.0-beta.3（2026-12-12）

- beta.2 的 [CI](https://github.com/YumengBao/bambu-printer-cli/actions/runs/48981045010) 和 [Release 构建/原生安装阶段](https://github.com/YumengBao/bambu-printer-cli/actions/runs/48981380557) 全部通过；上传后的草稿查询失败，未公开 Release。失败日志显示 REST `/releases/tags/<tag>` 返回 404。
- 官方 gh 实现区分已发布 Tag 查询与草稿查询。beta.3 改用 `gh release view --json databaseId,isDraft,assets`，同时覆盖草稿重试、公开版本保护及鉴权/网络错误分类。
- 提交修复前，Node.js 22.24.0 / macOS arm64 下执行 `./build.sh` 退出 0，27 项回归测试、npm 离线安装、两个包构建与 arm64 安装验收通过；x64 包在 Rosetta 下的完整安装验收通过。
- actionlint、语法、diff 检查和三种产物指纹/哈希验证通过。未改 CLI 控制逻辑，未执行实机打印。
- GitHub 公开发布仍必须通过两个原生架构的验收及附件 SHA256 校验；当前发布结果以对应 Tag 的 Actions 和 Release 附件为准。npm registry 按用户要求保持未启用。

| 本地候选产物 | SHA256 |
| --- | --- |
| `agentkit-bambu-cli-2.2.0-beta.3.tgz` | `61ae7ebd0b5d20cbbbfd33ab171cf864162205106202a7870977b88c8f601b8d` |
| `bambu-cli-2.2.0-beta.3-darwin-arm64.tar.gz` | `4adc76c4c6c4cbf014ef889fa9cf02448893ae030481a2db6a8c0055df8bd473` |
| `bambu-cli-2.2.0-beta.3-darwin-x64.tar.gz` | `bb337dfe250a0ec3718cc18ff09f8b38021ceecaa21ba099bdabbbe897cbc3e5` |

源码指纹：`4aeb17afb897c4e25dfb951f9f78e135a231f2da242c81bfd28fe87f96a02ea6`。本地打包时间戳与云端可能不同，下载时以 Release 的 SHA256SUMS 为准。

---

# GitHub 迁移与发布验证：2.2.0-beta.2（2026-12-12）

## 提交前本地验证

- Node.js 22.24.0 / macOS arm64 下执行 `./build.sh`，退出 0：24 项回归测试、npm 离线安装、两个独立包构建和原生 arm64 安装验收全部通过。
- `node scripts/smoke-standalone.cjs --target darwin-x64` 在 Rosetta 下通过，验证安装、包内 MCP、初始化、升级回退、入口冲突及配置保留。
- actionlint 1.7.12、shell/新增 JS 语法和 `git diff --check` 通过。
- 三个产物与源码指纹一致；发布校验器接受显式允许仿真的本地诊断，同时默认拒绝 Rosetta 报告，确保 GitHub Release 必须获得原生 Intel 报告。
- 原 Codebase 工作区保持未修改。GitHub 迁移保留目标仓库初始化提交，只导入源码快照，不推送其他仓库的历史。

## 云端验收与分发证据

GitHub 原生验收在推送源码后执行，不能用本地结果冒充已通过。以 [Actions](https://github.com/YumengBao/bambu-printer-cli/actions) 对应提交的实际结果，以及 [Release](https://github.com/YumengBao/bambu-printer-cli/releases) 附件为准。Release 工作流要求两种原生架构通过，校验源码、包哈希与报告一致后才公开附件。

Release 中的 `validation-npm.json`、`validation-darwin-arm64.json`、`validation-darwin-x64.json` 与 `SHA256SUMS` 是分发产物的证据；本地打包的 tar 时间戳可能不同，不应拿下面本地哈希代替云端附件哈希。

## 本地候选产物

| 产物 | SHA256 |
| --- | --- |
| `agentkit-bambu-cli-2.2.0-beta.2.tgz` | `4bbf1dad46e22907069cf2d1f4c2d4dffa4253ffb29efe7c0f4b171f59a1fae2` |
| `bambu-cli-2.2.0-beta.2-darwin-arm64.tar.gz` | `4b1ff42ead7b90b5dfbac20e219b94c3a88b12f7493c56c371b8d7d05cf79ae0` |
| `bambu-cli-2.2.0-beta.2-darwin-x64.tar.gz` | `d729b63ff7c05cb4b3625d321a49b3d0db67a6fcb4aec21c741ecf427924ad1a` |

源码指纹：`875ca8fea3ce2e2f4e90b5253e5093ad71ce1982933198c3f20a1315756372f6`。VALIDATION.md 不进入安装包，也不参与指纹。

本次不发布 npm registry；npm 包名与发布权限按用户要求后续配置。GitHub 自动发布不依赖本机 gh 登录或 npm 凭据。未执行实机打印验证，也未配置 Apple Developer ID 签名/公证。

---

以下是迁移前版本的历史记录，其产物和覆盖范围不代表本次 GitHub 分发结果。

# 2.2.0-beta.1 自带运行时安装包验证（2026-12-12）

本次改动只涉及独立 CLI 的打包、安装、发版脚本与说明；未修改打印机控制协议或用户配置。以下检查全部完成并通过后才提交代码。

## 本次已通过

- 构建环境：macOS 14.8.7 / Apple Silicon，Node.js 22.24.0、npm 10.9.2。独立包固定使用 Node.js 22.24.0。
- `npm run release -- --tag v2.2.0-beta.1 --dry-run` 退出 0：执行完整 `build.sh`，依赖锁安装、语法检查、19 项回归测试、npm 打包、离线 npm 安装、两个架构构建及当前架构独立安装验收均通过。
- npm `.tgz` 在空 HOME、空 npm 缓存、不可用 registry 和 `--offline --ignore-scripts` 下成功安装；启动的是安装包里的真实 MCP，完成 stdio 握手和工具发现。
- `node scripts/smoke-standalone.cjs --target darwin-arm64`：由上述构建流程执行，原生 Apple Silicon 验收通过。
- `node scripts/smoke-standalone.cjs --target darwin-x64`：在同一 Apple Silicon 主机借助 Rosetta 执行 Intel 二进制，验收通过。
- 两个独立包分别使用全新 HOME 和仅含系统命令的 PATH，确认找不到系统 node/npm；验证默认安装、含空格路径、自定义 prefix、PATH 命令入口、版本、未配置错误、包内运行时/MCP、非交互 init、配置权限 600、dry-run、重复安装、入口冲突保护、同版本内容冲突、升级、回退与配置保留。
- 正式版/Beta 通道选择、版本与 Tag 一致性、通道防倒退、同版本发布重试策略、运行时目标和校验失败处理的回归测试通过。真实 npm 写入未执行。
- 运行时下载 SHA256、最终产物 SHA256、源码指纹及两份安装报告一致；`git diff --check` 和 shell 语法检查通过。

机器可读证据在本次产物目录 `dist/validation-darwin-arm64.json`、`dist/validation-darwin-x64.json`、`dist/build-manifest.json` 和 `dist/standalone-*.json`。完整构建日志与 Intel 验收日志保存在执行机 `/tmp/bambu-standalone-validation-20261212/`，该临时目录不随仓库分发。运行时首次下载发生过网络超时；重试官方地址并通过锁定哈希校验后完成构建。

## 本次产物

| 产物 | SHA256 |
| --- | --- |
| `agentkit-bambu-cli-2.2.0-beta.1.tgz` | `13745ba0b0359add9d840d796d388b75fe77a62888688907016a6b023f8686b8` |
| `bambu-cli-2.2.0-beta.1-darwin-arm64.tar.gz` | `fc6fb13b80aebd08ddb545093d5bf6bda698316a4097f85b6b6d18025669178a` |
| `bambu-cli-2.2.0-beta.1-darwin-x64.tar.gz` | `a66acd185cd2b3c65c643a46642d77a603660764ed862a8d71dfaceb7030628e` |

源码指纹：`625507fa65ad603b6b947c876fdc8319a6283949d444468a9a2ea204775f34b9`。指纹包含源码、构建/安装/发布脚本、测试、版本锁及分发文档；本验证记录不进入安装包，也不参与源码指纹，避免记录哈希自引用。

## 验证边界

- 当前 Mac 上的隔离安装通过，未在另一台实体新 Mac 或原生 Intel Mac 上验证。Rosetta 结果不能替代原生 Intel 认证。
- 本次未进行打印机网络连接验收或实机写操作。下方 2.1.0 历史记录中的打印机只读连接超时不因本次安装测试而视为已修复。
- 未发布 npm、创建版本 Tag、上传 Release 附件或配置 Codebase 自动发版流水线；当前只是代码与本地构建产物验收。产品级 Developer ID 签名和公证尚未配置。
- 本记录为开发自查，不声明为独立审查。原有工作区、已安装 CLI 和打印机配置均未变更。

---

以下保留 2.1.0 的历史验证证据，其测试次数、产物哈希和未覆盖项对应旧版本，不表示本次重新执行。

# 2.1.0 历史安装包验证记录（2026-12-12）

本次目标：从本地单文件 CLI 整理独立源码项目，生成带 bambu-mcp 的安装包，在空用户配置环境中通过 init 完成首次配置并调用 MCP。

## 已通过

- `./build.sh`：按锁文件安装、语法检查、14 项测试、npm 打包、离线安装验收全部通过，退出码 0。构建环境：macOS arm64，Node.js 23.7.0 / npm 10.9.2。
- Node.js 24.13.1 下再次执行 `npm run check` 和 `npm run test:package`，均退出 0。
- 安装验收使用临时 HOME、空 npm 缓存、独立全局 prefix，并将 registry 指向不可用的本地地址、开启 `--offline`；确认执行的是安装目录内的 MCP，不是源码工作区或原有本机 MCP。
- 安装后 `--version`、`--help`、空配置错误、非交互 `init`、配置权限及 `doctor --offline` 通过；真实打包版 bambu-mcp 完成 stdio 握手和工具发现。
- 终端交互向导完成 IP、序列号、型号、隐藏访问码输入；访问码不回显，保存值正确，文件权限为 600。使用测试配置，随后清理。
- 回归覆盖：查询失败退出码、配置覆盖确认、无效配置、旧 env 兼容、JSON 配置优先级、初始化失败后保留配置、MCP 启动和工具超时、错误/调试日志脱敏、控制工具调用、打印忙碌和文件预检、dry-run 不写入、status 不能调用控制工具绕过确认。控制工具调用使用测试 MCP，不操作实机。
- `git diff --cached --check` 通过；源码和安装包不包含原本机工作区路径或打印机配置。

构建产物：`agentkit-bambu-cli-2.1.0.tgz`。

SHA256：`023137fde0b1c925c9d89e7320a16cb7fdbcc7a1561468d4795197b8b93840da`。

在新增本记录之前，对已暂存文件按路径排序并串接“路径 + NUL + 文件内容”得到的源码 SHA256：`43f1b831fbfc3058928fe9f97ab526651ad7b6cf9e8d987672f78c44f5f17ad4`。本记录不进入安装包；版本和依赖以 package.json / package-lock.json 为准。

## 未通过或未覆盖

- 使用本机已有 env 配置运行 `bambu doctor --timeout 8000 --json`，返回 `MCP error -32001: Request timed out`，退出码 3。当前打印机只读链路未通过，尚未确定网络、设备状态或配置中的具体原因。
- 未执行实机打印、运动、加热、灯光等写操作；不能把 fixture 测试或工具发现当作实机控制成功。
- 未在另一台实体 Mac 或 Intel Mac 上实测；安装验收是在当前 Mac 上隔离目录进行。
- Node.js 22 的最低版本依据上游 engines 要求，尚未完成该主版本运行验收；已验证 23.7.0 与 24.13.1。
- 本记录为开发自查，没有将其声明为独立代码审查。

## 既有用户影响

不变更线上服务、不修改已安装的本机 bambu 脚本、不覆盖用户打印机配置。安装新包后可通过 BAMBU_ENV_FILE 显式继续使用旧配置，或使用 init 保存新配置。status --tool 收敛为四项只读查询，控制操作需使用各自命令；JSON 查询失败现在正确返回非零退出码。
