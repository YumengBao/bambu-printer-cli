# Changelog

## Unreleased

- 增加无需 Node.js/npm/Homebrew 的 Mac 下载安装入口，支持最新正式版、指定 Beta、架构识别、校验与自定义安装目录。
- 增加 Agent 安装指引，明确 Studio local_bash 的 PATH、非交互初始化和安装验收边界。
- 增加下载失败、校验失败及版本选择回归测试，并在双架构 CI 中验收真实独立包的安装入口。

## 2.2.0-beta.4

- npm 包名改为 `@yumeng1/bambu-printer-cli`，命令仍为 `bambu`。
- GitHub Actions 使用 OIDC 发布已验收的同一 npm 产物，正式版与 Beta 分别进入 latest 和 beta 通道。
- 增加发布产物、锁文件包名和重试校验，不在发布阶段重新打包。

## 2.2.0-beta.3

- 修复上传后无法通过 Tag REST 接口读取 Release 草稿的问题，改用支持草稿的查询，并补充错误分类回归测试。

## 2.2.0-beta.2

- 增加 GitHub Actions 双架构原生安装验收，以及三种包、校验文件与验证报告的 Release 发布。
- 同步 GitHub 仓库与下载说明，npm registry 发布保留为后续配置。

## 2.2.0-beta.1

- 增加自带固定 Node.js 运行时的 Apple Silicon / Intel Mac 独立包。
- 增加无需 npm 的安装、版本切换、配置保留和冲突保护。
- 保留 npm 和本地 .tgz 安装，增加正式版/Beta 发布前检查、演练和发布脚本。
- 独立包使用包内 Node.js 启动 CLI 与 MCP；运行时校验值随源码锁定。

## 2.1.0

- 将本地 2.0.0 单文件 CLI 拆分成独立 npm 包，移除本机工作区固定路径。
- 打包 bambu-mcp、MCP SDK 和传递依赖，支持单个 tgz 离线安装。
- 新增 init 向导、访问码隐藏输入、私有权限配置、非交互配置和 doctor 检查。
- 保留显式 BAMBU_ENV_FILE、BAMBU_MCP_SERVER、BAMBU_MCP_SDK 兼容入口。
- 修复 JSON 状态查询失败时退出码仍为 0，以及灯光、速度命令忽略 dry-run 的问题。
- 新增构建脚本、版本锁、源码测试和隔离安装验收。
- 限定 status --tool 为只读查询，修复借查询入口绕过控制命令确认的问题。
