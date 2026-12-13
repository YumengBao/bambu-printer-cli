# Agent 入口

用户要求安装本仓库时，先完整阅读 [Agent 安装指引](docs/agent-install.md)，使用自带 Node.js 的 Mac 独立包。不要先安装 npm、Node.js 或 Homebrew，不要把仓库名称当作 npm 包名。

维护代码时先阅读 README.md、build.md 和目标脚本；安装入口变更需同步 Agent 指引与回归测试。不得覆盖用户的旧命令、打印机配置或关闭 macOS 安全检查。任何凭据都不得写入仓库或日志。
