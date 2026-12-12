// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const { die, note } = require("../errors.cjs");
const { num } = require("../options.cjs");
const { out } = require("../output.cjs");
const { withClient, callOrDie } = require("../client.cjs");
const { requireYes, audit, preflightRefuse, BUSY_STATES } = require("../safety.cjs");

async function cmdSimple(o, name, label, args, meta) {
  meta = meta || {};
  if (!meta.low) await requireYes(o, label);
  if (o.dryRun) { note("bambu: [dry-run] 未执行。计划: " + name + " " + JSON.stringify(args || {})); return; }
  return withClient(o, async (client) => {
    const v = await callOrDie(client, o, name, args || {});
    audit(o, { cmd: meta.cmd || name, args: args || {}, result: v });
    out(o, { tool: name, result: v }, label + " → " + JSON.stringify(v));
  });
}

async function cmdHeat(o) {
  const args = {};
  if (o.opt.nozzle !== undefined) args.nozzleC = num(o.opt.nozzle, "--nozzle", 0, 300);
  if (o.opt.bed !== undefined) args.bedC = num(o.opt.bed, "--bed", 0, 120);
  if (args.nozzleC === undefined && args.bedC === undefined) die(1, "用法: bambu heat --nozzle 60 [--bed 60]（0 = 关闭加热）");
  const st = await withClient(o, (c) => callOrDie(c, o, "bambu_status", {}));
  if (BUSY_STATES.includes(String((st || {}).state || "").toUpperCase())) {
    preflightRefuse(o, "打印机处于 " + st.state + "，打印中改目标温度会干扰成型");
  }
  return cmdSimple(o, "bambu_set_temps", "设定温度 " + JSON.stringify(args), args, { cmd: "heat" });
}

async function cmdCool(o) {
  const st = await withClient(o, (c) => callOrDie(c, o, "bambu_status", {}));
  if (BUSY_STATES.includes(String((st || {}).state || "").toUpperCase())) preflightRefuse(o, "打印中，拒绝关闭加热");
  return cmdSimple(o, "bambu_set_temps", "关闭加热（目标归零）", { nozzleC: 0, bedC: 0 }, { cmd: "cool" });
}

async function cmdHome(o) {
  const st = await withClient(o, (c) => callOrDie(c, o, "bambu_status", {}));
  if (BUSY_STATES.includes(String((st || {}).state || "").toUpperCase())) preflightRefuse(o, "打印中禁止回零（G28）");
  return cmdSimple(o, "bambu_home", "回零 G28", {}, { cmd: "home" });
}

async function cmdMove(o) {
  if (o.pos.includes("home") || o.opt.home) return cmdHome(o);
  const parts = [];
  if (o.opt.x !== undefined) parts.push("X" + num(o.opt.x, "--x", -50, 400));
  if (o.opt.y !== undefined) parts.push("Y" + num(o.opt.y, "--y", -50, 400));
  if (o.opt.z !== undefined) parts.push("Z" + num(o.opt.z, "--z", 0, 400));
  if (!parts.length) die(1, "用法: bambu move --x 100 --y 100 [--z 5] [--feed 3000]，或 bambu move home");
  const feed = o.opt.feed !== undefined ? num(o.opt.feed, "--feed", 60, 20000) : 3000;
  const line = "G1 " + parts.join(" ") + " F" + feed;
  const st = await withClient(o, (c) => callOrDie(c, o, "bambu_status", {}));
  if (BUSY_STATES.includes(String((st || {}).state || "").toUpperCase())) preflightRefuse(o, "打印中禁止手动移动（会撞模型）");
  return cmdSimple(o, "bambu_gcode", "移动 " + line, { line }, { cmd: "move" });
}

async function cmdGcode(o) {
  const line = o.pos.slice(1).join(" ");
  if (!line) die(1, "用法: bambu gcode \"G28\"（多行用 \\n 分隔）");
  if (/M112|M999|M502/i.test(line)) {
    preflightRefuse(o, "该 G-code 含急停/恢复出厂类指令（M112/M999/M502），风险极高");
  }
  return cmdSimple(o, "bambu_gcode", "发送 G-code: " + line.replace(/\n/g, " ⏎ "), { line }, { cmd: "gcode" });
}
async function cmdLight(o) {
  const mode = o.pos[1] || "on";
  if (!["on", "off", "flashing"].includes(mode)) die(1, "用法: bambu light on|off|flashing");
  if (o.dryRun) return cmdSimple(o, "bambu_light", "灯光", { mode }, { low: true });
  return withClient(o, async (client) => {
    const v = await callOrDie(client, o, "bambu_light", { mode });
    audit(o, { cmd: "light", mode, result: v });
    out(o, { mode, result: v }, "灯光 → " + mode + "  " + JSON.stringify(v));
  });
}

async function cmdSpeed(o) {
  const lvl = num(o.pos[1], "speed", 1, 4);
  if (!Number.isInteger(lvl)) die(1, "speed 需要 1-4 的整数");
  if (o.dryRun) return cmdSimple(o, "bambu_set_speed", "速度档", { level: lvl }, { low: true });
  return withClient(o, async (client) => {
    const v = await callOrDie(client, o, "bambu_set_speed", { level: lvl });
    audit(o, { cmd: "speed", level: lvl, result: v });
    out(o, { level: lvl, result: v }, "速度档 → " + lvl + "  " + JSON.stringify(v));
  });
}


module.exports = { cmdSimple, cmdHeat, cmdCool, cmdHome, cmdMove, cmdGcode, cmdLight, cmdSpeed };
