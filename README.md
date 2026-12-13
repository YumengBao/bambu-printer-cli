# Bambu CLI

通过命令行在局域网内查询和控制 Bambu 打印机。安装包自带 [Eyalm321/bambu-mcp](https://github.com/Eyalm321/bambu-mcp) 及 MCP SDK，无需克隆 MCP 源码、手动启动服务或配置 AI 客户端。

## 功能

- `bambu init`：打印机配置向导，隐藏输入访问码，保存后执行只读连接检查。
- `bambu doctor`：检查 CLI、Node.js、MCP 工具和打印机连接；`--offline` 只检查本地安装。
- 状态、温度、AMS 耗材、HMS 告警、打印机文件列表查询。
- 上传已切片文件、提交打印、暂停、恢复、停止、灯光和速度控制。
- 温度设置、回零、移动、G-code、文件下载与删除、相机截图。
- JSON 输出、操作预检、确认和本地审计日志。

本项目是独立 CLI，打印机通信由包内 bambu-mcp 实现。型号和固件会影响可用功能；本版本接受 P1S/P1P/P2S/X1/X1C/X1E/H2D，H2D 使用 H2D 协议，其余使用上游 P1S 协议。接受配置不代表所有型号、固件均经实机认证。上游 0.4.2 明确提示 P2S 相机截图不受支持，打印提交也应以设备实际反馈为准。

## 安装

从 [GitHub Releases](https://github.com/YumengBao/bambu-printer-cli/releases) 下载 npm `.tgz`、Apple Silicon 或 Intel 独立包及校验文件。三种包的功能与配置位置一致。正式版为 `X.Y.Z`，Beta 为 `X.Y.Z-beta.N`；示例版本请替换成实际发布版本。

### 一条命令安装（推荐）

在 Mac 终端执行，无需预装 Node.js、npm、Homebrew 或克隆仓库。安装器自动识别芯片，从 GitHub Release 下载自带运行时的独立包，校验 SHA256 后安装，并执行离线诊断。

安装最新正式版：

```bash
/bin/bash -o pipefail -c 'curl -fsSL https://raw.githubusercontent.com/YumengBao/bambu-printer-cli/main/install.sh | /bin/sh -s -- "$@"' --
```

若尚无正式版，脚本明确报错，不会自动改装 Beta。愿意使用测试版时，可以指定已发布的 Beta，例如：

```bash
/bin/bash -o pipefail -c 'curl -fsSL https://raw.githubusercontent.com/YumengBao/bambu-printer-cli/main/install.sh | /bin/sh -s -- "$@"' -- --version 2.2.0-beta.3
```

其他版本替换 `--version` 的值；自定义目录追加 `--prefix "$HOME/tools/bambu"`。同样的命令可重复安装或切换版本，已有打印机配置保留；冲突入口不会覆盖。安装器代码默认取 main，需固定代码时可将 URL 中的 main 替换为已核验的提交 SHA。

安装完成后，直接运行：

```bash
"$HOME/.local/bin/bambu" --version
"$HOME/.local/bin/bambu" init
```

如需直接输入 `bambu`，在当前终端执行 `export PATH="$HOME/.local/bin:$PATH"`，并按需加入 `~/.zshrc`。安装器不会修改 shell 配置；自定义 prefix 使用安装器输出的路径。Studio 本地执行建议使用完整路径，不依赖 `.zshrc`。

上述命令会执行本仓库提供的安装脚本，应先确认信任来源，也可先下载阅读再执行。SHA256 用于检查包与发布文件一致；本方案不等于 Apple 签名或公证，不保证企业设备策略等所有环境下都不拦截。脚本不会清除隔离标记或关闭系统安全检查；如仍提示无法验证 `node`，停止并按实际系统提示排查。

交给 Codex 等 Agent 安装时，可直接说“帮我安装 [bambu-printer-cli](https://github.com/YumengBao/bambu-printer-cli)，使用 2.2.0-beta.3”。Agent 应先读 [Agent 安装指引](docs/agent-install.md)，完成安装后再收集打印机配置；不能把离线检查通过当作打印机已经连通。

### Mac 独立包：无需预装 Node.js 或 npm

Apple Silicon 选择 `darwin-arm64`，Intel 选择 `darwin-x64`。当前运行时要求 macOS 11 或更新版本；原生 Intel Mac 验证状态见 [验证记录](https://github.com/YumengBao/bambu-printer-cli/blob/main/VALIDATION.md)。

```bash
# 在包含压缩包和校验文件的目录执行
shasum -a 256 -c bambu-cli-2.2.0-beta.4-darwin-arm64.tar.gz.sha256
tar -xzf bambu-cli-2.2.0-beta.4-darwin-arm64.tar.gz
cd bambu-cli-2.2.0-beta.4-darwin-arm64
./install.sh
export PATH="$HOME/.local/bin:$PATH"
bambu --version
bambu doctor --offline
bambu init
```

安装包包含固定版本的 Node.js、CLI、bambu-mcp 及完整依赖，安装和本地诊断无需访问网络。`bambu init` 的连接检查仍需要访问打印机局域网。Node.js 放在产品目录内，不创建系统 `node` 或 `npm` 命令。

默认入口是 `~/.local/bin/bambu`，程序存放于 `~/.local/lib/bambu-cli/<版本>-<架构>/`。可将 PATH 设置加入 `~/.zshrc`；安装器不会自动编辑 shell 配置。也可使用 `./install.sh --prefix /your/user-writable/path`，再将该目录的 `bin` 加入 PATH。

入口若已有其他程序（例如旧脚本或 npm 安装的 bambu），安装会停止并提示选择其他 prefix 或自行备份，不会直接覆盖。路径包含空格也受支持。

升级或切换正式版/Beta：运行相应包里的 `install.sh`，激活链接切到该版本，打印机配置保持不变。历史版本目录保留，可重新运行旧版本目录中的 `install.sh` 回退；自定义安装目录需继续传入相同的 `--prefix`。同版本重复安装允许内容一致；同版本内容冲突会停止。

### npm registry 安装

需要预装 Node.js 22+ 和 npm 10+。在维护者已将包发布到目标 registry 后：

```bash
npm install -g @yumeng1/bambu-printer-cli@latest  # 正式版
# 或
npm install -g @yumeng1/bambu-printer-cli@beta    # Beta
bambu init
```

Beta 版使用 `@beta`；只有正式版发布后才提供 `@latest`。发布通道与 GitHub 自动发布配置见 [release.md](release.md)。

### 本地 npm .tgz 安装

同样需要 Node.js 22+ 和 npm 10+。取得产物或按照 [build.md](build.md) 构建：

```bash
npm install --global ./yumeng1-bambu-printer-cli-2.2.0-beta.4.tgz
bambu doctor --offline
bambu init
```

`.tgz` 自带 MCP 和完整运行依赖；离线安装可以使用 `--offline --ignore-scripts --no-audit --no-fund`。目录不可写时可加 `--prefix "$HOME/.local"`，再配置对应 PATH。不要与独立包共用同一个已占用的 `bambu` 入口，使用 `type -a bambu` 确认实际调用版本。

## 快速开始

在打印机上启用当前固件所需的 LAN 访问设置，获取 IP、序列号和访问码。Mac 需能够访问打印机网络。然后执行：

```bash
bambu init
bambu status
bambu ams
bambu files
```

向导依次询问 IP、序列号、型号和访问码。访问码输入不会显示；配置默认保存在 `~/.config/bambu/config.json`，权限为 `600`。已有配置会要求确认后才覆盖。

保存后自动读取打印机状态。连接失败时退出码非零，但保留配置；修复网络、LAN 设置或访问码后运行 `bambu doctor` 重试。暂时没有打印机网络时，可先用 `bambu init --no-check` 完成配置。

上传并打印一个**已经切片、匹配打印机和耗材的**文件：

```bash
bambu upload ./model.gcode.3mf --yes
bambu print model.gcode.3mf --ams 0 --dry-run
bambu print model.gcode.3mf --ams 0 --yes
bambu status
```

AMS 编号为零基：`--ams 0` 表示第一槽，多耗材用逗号分隔。使用外置料盘时把 `--ams 0` 换成 `--no-ams`。未指定 AMS 槽位时，CLI 沿用旧版逻辑选择第一个报告为已装料的槽位；请核对耗材。

```bash
bambu pause
bambu resume
bambu stop --yes
bambu light on
bambu speed 2
bambu temps
bambu status --json
bambu --help
```

上传、打印、停止、温度、运动、G-code、删除操作沿用确认机制：交互环境输入 `yes`，自动化环境显式传 `--yes`。`--dry-run` 不发控制指令，打印、运动等预检仍可能读取打印机状态。`--force` 沿用旧版行为，可绕过 CLI 预检，但不绕过 MCP 自身限制。

`status --tool` 只接受 `bambu_status`、`bambu_temps`、`bambu_hms`、`bambu_ams`，不能用于调用控制工具。

本 CLI 不提供模型切片命令；STL/STEP/未切片 3MF 需先通过 Bambu Studio 或其他匹配的切片工具生成打印文件。控制已有打印任务不需要安装切片软件。

## 配置与自动化

使用不同配置文件管理不同打印机：

```bash
bambu init --config "$HOME/.config/bambu/office.json"
bambu status --config "$HOME/.config/bambu/office.json"
```

非交互初始化从标准输入读取访问码，避免将其作为命令行参数或写进命令历史：

```bash
# access-code.txt 应来自受控凭据来源；不要提交到代码仓库。
bambu init --ip 192.168.1.42 --serial YOUR_SERIAL --model P2S \
  --access-code-stdin --no-check < /secure/access-code.txt
```

访问码按文件原文读取，只去掉末尾换行。覆盖已有配置时另加 `--yes`。输出和审计不包含配置访问码。

| 选项或环境变量 | 作用 |
| --- | --- |
| `--config PATH` | 显式 JSON 配置，优先级最高 |
| `BAMBU_CONFIG` | JSON 配置文件路径 |
| `BAMBU_ENV_FILE` | 兼容旧版 `.env` 连接文件；指定 JSON 配置时忽略它 |
| `XDG_CONFIG_HOME` | 默认配置根目录，默认 `~/.config` |
| `XDG_STATE_HOME` | 审计根目录，默认 `~/.local/state` |
| `BAMBU_MCP_SERVER` | 高级用途：覆盖 MCP 入口；通常无需设置 |
| `BAMBU_MCP_SDK` | 兼容旧版 SDK 路径覆盖；通常无需设置 |
| `--timeout MS` | 单次 MCP 请求超时，默认 45000 毫秒 |
| `--debug` | 输出 MCP 日志，连接访问码会脱敏 |

旧版 `.env` 需包含 `BAMBU_IP`、`BAMBU_SERIAL`、`BAMBU_ACCESS_CODE`、`BAMBU_MODEL`。其中 `BAMBU_*` 限制选项和 `SLICER_BIN` 会继续传给 MCP。新 JSON 配置的连接字段优先于 shell 中同名变量；MCP 的其他 `BAMBU_*` 选项仍可通过环境变量设置。

审计日志默认位于 `~/.local/state/bambu/audit.log`。配置是本地明文凭据文件，受文件权限保护，不会打进安装包或提交仓库。修改访问码时重新运行 `bambu init`。

| 退出码 | 含义 |
| --- | --- |
| 0 | 命令完成（控制请求已提交不等于物理动作已完成） |
| 1 | 参数或运行错误 |
| 2 | 依赖或配置错误 |
| 3 | MCP 工具执行失败或打印机状态检查失败 |
| 4 | MCP 启动或握手失败 |
| 5 | 操作未确认或取消 |
| 6 | 控制预检拒绝 |

## 排障与维护

- 找不到命令：检查安装 prefix 的 `bin` 是否在 PATH，执行 `type -a bambu` 确认使用的入口。
- `doctor --offline` 失败：检查配置及自定义 MCP/SDK 环境变量；独立包使用包内 Node.js，npm 包需检查系统 Node.js 版本。
- `doctor` 连接超时：确认打印机在线、LAN 访问设置、IP、访问码、序列号，以及 Mac 到打印机的网络路径。
- 状态为 `UNKNOWN`：连接没有收到有效设备状态，`doctor` 会报告失败，不将其标记为可用。
- 固件拒绝控制或相机失败：查看包内 bambu-mcp 文档与设备实际反馈；不把命令发送成功当作实机完成。
- npm 卸载：`npm uninstall -g @yumeng1/bambu-printer-cli`（自定义 prefix 时带同样的 `--prefix`）。独立包卸载：确认入口指向安装器管理的目录后，移除该 prefix 下的 `bin/bambu` 软链接与 `lib/bambu-cli` 产品目录；不要删除 `~/.config/bambu` 和审计目录，除非希望清除配置。

开发、测试和打包见 [build.md](build.md)，版本变化见 [CHANGELOG.md](CHANGELOG.md)，上游与依赖说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
