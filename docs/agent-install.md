# Agent 安装 Bambu CLI

适用于用户说“帮我安装 bambu-printer-cli”并提供本仓库链接。目标是安装可运行的 CLI，再按用户提供的信息配置打印机。安装程序不等于获准打印或控制设备。

## 选择版本

- 用户指定版本时，使用 `--version X.Y.Z` 或 `--version X.Y.Z-beta.N`。不存在或缺少当前架构附件时停止并报告，不自动换版本。
- 用户未指定版本时，默认最新正式版；引导脚本通过本仓库 `/releases/latest` 解析一次版本，随后全部下载固定到这个版本。
- 若仓库尚无正式版，先查看 [Releases](https://github.com/YumengBao/bambu-printer-cli/releases) 并询问用户是否接受明确的 Beta 版本。不要把 Beta 当作稳定版，也不要推断 main 中的 package.json 版本已经发布。
- Beta 安装示例使用已发布的 `2.2.0-beta.3`；这不是自动更新的通道。正式版/测试版都可通过显式版本升级或回退。

## 检查环境与已有安装

先执行只读检查：

```bash
uname -s
uname -m
sw_vers -productVersion
type -a bambu || true
ls -ld "$HOME/.local/bin/bambu" "$HOME/.local/lib/bambu-cli/current" 2>/dev/null || true
```

仅支持 macOS。引导脚本自动识别 Apple Silicon/Intel，在 Rosetta 终端也选择 Apple Silicon 原生包。当前包所需 macOS 版本见 README。下载与校验使用系统工具，不依赖 git、jq、Python、Node.js、npm 或 Homebrew。

已有 `bambu` 时，先确认其来源与版本；默认入口如果属于旧脚本或 npm 安装，独立包安装器会拒绝覆盖。不要删除、强制覆盖或擅自更改用户已有入口。可使用用户认可的其他 `--prefix`，并在后续调用中保持该路径。

## 下载并安装

人类的一条命令见 [README](../README.md#一条命令安装推荐)。Agent 推荐先下载脚本到私有临时目录，读取后执行，便于检查来源与诊断。以下示例安装用户已同意的 Beta：

```bash
(
  set -eu
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  curl --fail --location --proto '=https' --proto-redir '=https' \
    --output "$work/install.sh" \
    https://raw.githubusercontent.com/YumengBao/bambu-printer-cli/main/install.sh
  # 阅读下载的安装脚本后执行；需要固定安装器代码时，把 main 换成已核验的提交 SHA。
  /bin/sh "$work/install.sh" --version 2.2.0-beta.3
)
```

如果工具调用需要分步阅读，保留临时目录至执行完成，再清理；不要在第一步退出子 shell 时就删除待执行脚本。默认稳定版省略 `--version`。自定义目录追加 `--prefix "$HOME/tools/bambu"`。

脚本从固定的 `YumengBao/bambu-printer-cli` GitHub Release 下载对应架构包和 `.sha256`，校验后才解压并调用包内安装器；安装后核对版本并执行隔离的离线诊断。SHA256 证明与同一来源的发布文件一致，不代表 Apple 公证或独立的来源认证。

网络下载可能超过默认工具超时。Studio `local_bash` 单次最长 300000 ms；超过时如实报告，先检查安装状态，不盲目重放不明结果的操作。不把安装作为后台进程启动：连接执行器会在调用结束时清理子进程。

## 验证和 PATH

使用安装器输出的完整路径，不能只依赖 PATH 中的同名旧命令：

```bash
"$HOME/.local/bin/bambu" --version
"$HOME/.local/bin/bambu" doctor --offline
```

版本必须等于选择的 Release，`doctor --offline` 必须退出 0。安装器不会修改 `.zshrc`、`.bashrc` 或父进程环境。用户的日常终端可设置 `export PATH="$HOME/.local/bin:$PATH"`，并按需写入自己的 shell 配置。

Studio `local_bash` 每次使用独立的非交互 Bash，不读取 `.zshrc`；首次连接时的目录不是执行白名单。默认直接使用 `"$HOME/.local/bin/bambu"`；自定义 prefix 使用其完整路径。一次调用的 `export PATH` 不会持续到下一次调用。

## 配置打印机

如果用户尚未提供 IP、序列号、型号和访问码，先完成安装并报告“CLI 已安装，打印机待配置”，然后请求必要信息。不能虚构配置、读取不相关的密钥或把离线诊断当作打印机连接成功。

推荐用户在 Mac 的交互终端运行：

```bash
"$HOME/.local/bin/bambu" init
```

Studio `local_bash` 没有交互终端，不能直接等待这个向导。若已有用户授权的安全凭据文件，可以使用非交互模式：

```bash
"$HOME/.local/bin/bambu" init --ip 192.168.1.42 --serial YOUR_SERIAL --model P2S \
  --access-code-stdin < /secure/access-code.txt
```

路径和设备参数是示例，必须替换为用户的真实配置。不要把访问码写入命令参数、聊天、日志或仓库；不要默认加 `--yes` 覆盖已有配置。`--no-check` 仅用于用户接受暂不检查连接的场景，此时必须报告“尚未验证打印机连接”。

用户完成配置后，可以在授权范围内用 `doctor` / `status --json` 只读验证。安装验收不得运行打印、暂停、运动、加热、灯光或删除命令。

## 失败处理与交付

- 下载失败/无正式版/架构附件不存在：报告失败阶段与选定版本，不改用其他仓库或未知镜像。
- SHA256 不一致：停止，不跳过校验；保留用户已有安装。
- 旧入口冲突：说明占用路径，保留原文件；选择其他 prefix 或由用户处理旧入口。
- macOS 拦截 `node`：此发布方式不等于 Apple 签名/公证。保留安全检查，收集系统版本和原始错误并报告；不运行 `xattr -d`、`spctl --master-disable` 等放行或禁用命令。不要承诺终端下载在所有设备策略下免提示。
- 安装成功后，报告准确版本、架构、入口路径、离线诊断结果，以及打印机是已连通还是待配置。网络/MCP/设备失败不能标为成功。

开发者如何复现安装验收见 [build.md](../build.md#下载入口验收)。
