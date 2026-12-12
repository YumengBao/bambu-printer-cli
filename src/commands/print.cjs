// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const { die, note } = require("../errors.cjs");
const { num } = require("../options.cjs");
const { out } = require("../output.cjs");
const { withClient, call, callOrDie } = require("../client.cjs");
const { requireYes, audit, loadedSlots, hasFile, preflightRefuse, BUSY_STATES } = require("../safety.cjs");

async function cmdPrint(o) {
  const remote = o.pos[1];
  if (!remote) die(1, "用法: bambu print <remoteName> [--plate N] [--ams 0,3] [--no-ams]");

  let plan;
  const got = await withClient(o, async (client) => {
    const status = await callOrDie(client, o, "bambu_status", {});
    const files = await call(client, o, "bambu_list_files", {});
    const ams = o.noAms ? { ok: true, value: null } : await call(client, o, "bambu_ams", {});
    return { status, files, ams };
  });

  const st = got.status || {};
  if (BUSY_STATES.includes(String(st.state || "").toUpperCase())) {
    preflightRefuse(o, "打印机处于 " + st.state + "，不能开始新打印（当前任务 " + (st.subtask || "?") + "）");
  }
  if (!got.files.ok) preflightRefuse(o, "无法列出打印机文件，无法确认目标文件存在：" + got.files.error);
  if (!hasFile(got.files.value, remote)) preflightRefuse(o, "打印机上找不到文件 " + remote + "（先 bambu upload 或用 bambu files 核对）");

  let args = { remoteName: remote };
  if (o.opt.plate !== undefined) args.plate = num(o.opt.plate, "--plate", 1, 99);
  if (o.opt.bedLeveling) { if (!["auto", "on", "off"].includes(o.opt.bedLeveling)) die(1, "--bed-leveling 只能是 auto|on|off"); args.bedLeveling = o.opt.bedLeveling; }
  if (o.opt.bedType) args.bedType = o.opt.bedType;
  if (o.timelapse) args.timelapse = true;

  if (o.noAms) {
    args.useAms = false;
  } else {
    args.useAms = true;
    const slots = loadedSlots(got.ams.ok ? got.ams.value : null);
    if (o.opt.ams) {
      args.amsMapping = String(o.opt.ams).split(",").map((s) => {
        const n = Number(s.trim());
        if (!Number.isInteger(n) || n < 0 || n > 255) die(1, "--ams 需要 0-255 的整数列表，如 1,3");
        if (n < 254 && !slots.has(n)) preflightRefuse(o, "AMS 槽位 " + n + " 为空（已装载槽位: " + ([...slots.keys()].join(",") || "无") + "）");
        return n;
      });
    } else {
      if (!slots.size) preflightRefuse(o, "AMS 没有任何装载耗材的槽位；可加 --no-ams 走外置料盘，或先装料");
      args.amsMapping = [[...slots.keys()][0]];
      note("bambu: 未指定 --ams，自动选用第一个已装载槽位 " + args.amsMapping[0] + "（" +
        slots.get(args.amsMapping[0]).type + " " + slots.get(args.amsMapping[0]).colorHex + "）");
    }
  }

  plan = "打印 " + remote + "  参数=" + JSON.stringify(args) + "  当前状态=" + (st.state || "?");
  await requireYes(o, plan);
  if (o.dryRun) { note("bambu: [dry-run] 未启动打印。计划: bambu_print_file " + JSON.stringify(args)); return; }
  return withClient(o, async (client) => {
    const v = await callOrDie(client, o, "bambu_print_file", args);
    audit(o, { cmd: "print", remote, args, result: v });
    out(o, { started: v, args }, "已提交打印: " + JSON.stringify(v) + "\n用 bambu status 跟进进度。");
  });
}

module.exports = { cmdPrint };
