// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const { die, C, color } = require("./errors.cjs");
const { AUDIT_LOG } = require("./safety.cjs");
const VALUE_FLAGS = {
  "--timeout": "timeout", "--name": "name", "--remote": "name", "--plate": "plate",
  "--ams": "ams", "--bed-leveling": "bedLeveling", "--bed-type": "bedType",
  "--nozzle": "nozzle", "--bed": "bed", "--tool": "tool",
  "--config": "config", "--ip": "ip", "--serial": "serial", "--model": "model",
  "--x": "x", "--y": "y", "--z": "z", "--feed": "feed",
};

function parse(argv) {
  const o = {
    json: false, debug: false, yes: false, dryRun: false, force: false,
    timelapse: false, noAms: false, timeout: 45000, pos: [], opt: {},
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--version" || a === "-v") { o.version = true; continue; }
    if (a === "--offline") { o.offline = true; continue; }
    if (a === "--no-check") { o.noCheck = true; continue; }
    if (a === "--access-code-stdin") { o.accessCodeStdin = true; continue; }
    if (a === "-h" || a === "--help") { o.help = true; continue; }
    if (a === "--json") { o.json = true; continue; }
    if (a === "--debug") { o.debug = true; continue; }
    if (a === "-y" || a === "--yes") { o.yes = true; continue; }
    if (a === "--dry-run") { o.dryRun = true; continue; }
    if (a === "--force") { o.force = true; continue; }
    if (a === "--timelapse") { o.timelapse = true; continue; }
    if (a === "--no-ams") { o.noAms = true; continue; }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const key = eq === -1 ? a : a.slice(0, eq);
      const mapped = VALUE_FLAGS[key];
      if (!mapped) die(1, "未知参数 " + a + "（--help 查看用法）");
      let val = eq === -1 ? argv[++i] : a.slice(eq + 1);
      if (val === undefined || val === "" || val.startsWith("--")) die(1, key + " 需要一个值");
      o.opt[mapped] = val;
      continue;
    }
    o.pos.push(a);
  }
  const t = Number(o.opt.timeout);
  if (o.opt.timeout !== undefined && (!Number.isInteger(t) || t <= 0)) die(1, "--timeout 需要正整数毫秒");
  o.timeout = o.opt.timeout === undefined ? 45000 : t;
  return o;
}

const num = (v, label, min, max) => {
  const n = Number(v);
  if (!Number.isFinite(n)) die(1, label + " 需要数字，收到 " + v);
  if (n < min || n > max) die(1, label + " 超出范围 " + min + "~" + max + "，收到 " + n);
  return n;
};

function usage() {
  process.stdout.write([
    color("bambu — Bambu 打印机命令行（读 + 写）", C.green),
    "",
    "首次使用: bambu init → bambu doctor → bambu status",
    "  bambu init [--ip IP --serial SN --model P2S --access-code-stdin]",
    "             [--no-check] [--yes]  保存配置；默认做只读连接检查",
    "  bambu doctor [--offline]         检查依赖、MCP 工具和打印机连接",
    "  --config PATH                   配置文件（默认 ~/.config/bambu/config.json）",
    "  --version                       显示版本",
    "",
    color("读操作", C.dim),
    "  bambu status [--json] [--tool <name>]   状态摘要（默认含 status/temps/hms/ams）",
    "  bambu temps | ams | hms                 单项查询",
    "  bambu files [dir]                       列出打印机存储文件",
    "  bambu snapshot [输出路径]               抓一帧相机 JPEG",
    "  bambu download <remoteName> <localPath> 下载文件",
    "",
    color("写操作（HIGH：需 --yes）", C.dim),
    "  bambu upload <本地文件> [--name 远端名]                      上传切片文件",
    "  bambu print <remoteName> [--plate 1] [--ams 1,3] [--no-ams]",
    "             [--bed-leveling auto|on|off] [--bed-type textured_plate] [--timelapse]",
    "  bambu stop                                                   取消打印（不可恢复）",
    "  bambu heat --nozzle 60 [--bed 60]                            设定目标温度（0=关闭）",
    "  bambu cool                                                   喷嘴与热床目标归零",
    "  bambu home                                                   回零 G28（打印中禁止）",
    "  bambu move [--x 100] [--y 100] [--z 5] [--feed 3000] | home",
    "  bambu gcode \"<gcode>\"                                        发送原始 G-code（可多行）",
    "  bambu delete <remoteName>                                    永久删除远端文件",
    "",
    color("写操作（LOW：免确认）", C.dim),
    "  bambu pause | resume                                         暂停 / 继续",
    "  bambu light on|off|flashing                                  腔体灯",
    "  bambu speed 1|2|3|4                                          1静音 2标准 3运动 4狂暴",
    "",
    color("通用参数", C.dim),
    "  --yes/-y      确认执行高危操作（非交互环境必需）",
    "  --dry-run     只预检并打印计划，不发送控制指令（部分命令会读取状态）",
    "  --force       跳过预检拦截（仍会写审计日志）",
    "  --json        机器可读输出",
    "  --debug       透传 bambu-mcp 的 stderr",
    "  --timeout ms  单次工具调用超时，默认 45000",
    "",
    "环境变量: BAMBU_CONFIG / BAMBU_ENV_FILE / BAMBU_MCP_SERVER / BAMBU_MCP_SDK",
    "审计日志: " + AUDIT_LOG,
    "",
  ].join("\n"));
  return;
}

module.exports = { parse, num, usage };
