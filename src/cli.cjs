// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const { die, note } = require("./errors.cjs");
const { parse, usage } = require("./options.cjs");
const { cmdStatus } = require("./commands/read.cjs");
const { cmdFiles, cmdUpload, cmdDelete, cmdDownload, cmdSnapshot } = require("./commands/files.cjs");
const { cmdPrint } = require("./commands/print.cjs");
const { cmdSimple, cmdHeat, cmdCool, cmdHome, cmdMove, cmdGcode, cmdLight, cmdSpeed } = require("./commands/control.cjs");
async function main(argv = process.argv.slice(2)) {
  const o = parse(argv);
  if (o.version) { console.log(require("../package.json").version); return; }
  if (o.help || !o.pos.length) return usage();
  const cmd = o.pos[0];

  switch (cmd) {
    case "init": return require("./init.cjs").cmdInit(o);
    case "doctor": return require("./doctor.cjs").cmdDoctor(o);
    case "status": return cmdStatus(o);
    case "temps": o.opt.tool = "bambu_temps"; return cmdStatus(o);
    case "ams": o.opt.tool = "bambu_ams"; return cmdStatus(o);
    case "hms": o.opt.tool = "bambu_hms"; return cmdStatus(o);
    case "files": return cmdFiles(o);
    case "upload": return cmdUpload(o);
    case "print": return cmdPrint(o);
    case "pause": return cmdSimple(o, "bambu_pause", "暂停打印", {}, { low: true, cmd: "pause" });
    case "resume": return cmdSimple(o, "bambu_resume", "继续打印", {}, { low: true, cmd: "resume" });
    case "stop": return cmdSimple(o, "bambu_stop", "取消打印（不可恢复）", {}, { cmd: "stop" });
    case "heat": return cmdHeat(o);
    case "cool": return cmdCool(o);
    case "home": if (o.dryRun) { note("bambu: [dry-run] 预检回零前置条件（需读状态）"); } return cmdHome(o);
    case "move": return cmdMove(o);
    case "gcode": return cmdGcode(o);
    case "delete": return cmdDelete(o);
    case "download": return cmdDownload(o);
    case "snapshot": return cmdSnapshot(o);
    case "light": return cmdLight(o);
    case "speed": return cmdSpeed(o);
    default: die(1, "未知子命令: " + cmd + "（--help 查看用法）");
  }
}
module.exports = { main };
