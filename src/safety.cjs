// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline");
const { die, note, C, color } = require("./errors.cjs");
const AUDIT_DIR = path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local/state"), "bambu");
const AUDIT_LOG = path.join(AUDIT_DIR, "audit.log");
const BUSY_STATES = ["RUNNING", "PAUSE", "PREPARE", "SLICING"];
function ask(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
    rl.question(q, (a) => { rl.close(); resolve(a); });
  });
}

async function requireYes(o, what) {
  if (o.dryRun) return;
  if (o.yes) return;
  if (!process.stdin.isTTY) {
    note("bambu: 该操作需要确认，但当前非交互环境。请显式加 --yes 重新执行。");
    note("  待确认操作: " + what);
    die(5, "操作未确认");
  }
  const ans = await ask("确认 " + what + " ？输入 yes 继续: ");
  if (ans.trim().toLowerCase() !== "yes") { note("bambu: 已取消。"); die(5, "操作未确认"); }
}

function audit(o, entry) {
  try {
    fs.mkdirSync(AUDIT_DIR, { recursive: true });
    fs.appendFileSync(AUDIT_LOG, JSON.stringify(Object.assign({
      ts: new Date().toISOString(), dryRun: !!o.dryRun,
    }, entry)) + "\n");
  } catch { /* 审计失败不阻断主流程，但会提示 */ note("bambu: 警告——审计日志写入失败"); }
}
function loadedSlots(ams) {
  const m = new Map();
  if (!ams || !Array.isArray(ams.units)) return m;
  for (const u of ams.units) for (const s of (u.slots || [])) if (s.type) m.set(Number(s.slot), s);
  return m;
}

function hasFile(files, name) {
  const norm = (s) => String(s).replace(/^\/+/, "").toLowerCase();
  const target = norm(name);
  const names = (files?.files || []).map(norm);
  if (names.includes(target)) return true;
  return (files?.entries || []).some((e) => norm(e.name) === target && !e.dir);
}

function preflightRefuse(o, msg) {
  if (o.force) { note("bambu: " + color("警告", C.yellow) + " 预检未通过但 --force 已指定，继续：" + msg); return; }
  note("bambu: 预检拒绝 —— " + msg);
  note("  如确认要绕过，追加 --force（仍会写审计日志）");
  die(6, msg);
}

module.exports = { ask, requireYes, audit, loadedSlots, hasFile, preflightRefuse, BUSY_STATES, AUDIT_LOG };
