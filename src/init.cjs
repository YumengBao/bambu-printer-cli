// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const fs = require("node:fs");
const readline = require("node:readline");
const { Writable } = require("node:stream");
const { configPath, readConfig, validateConfig, saveConfig, configEnv } = require("./config.cjs");
const { die, note } = require("./errors.cjs");
const { cmdDoctor } = require("./doctor.cjs");

function prompt(question, hidden = false) {
  return new Promise((resolve, reject) => {
    let muted = false;
    const output = new Writable({ write(chunk, encoding, done) {
      if (!muted) process.stderr.write(chunk, encoding);
      done();
    } });
    output.isTTY = true;
    const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
    let answered = false;
    rl.on("SIGINT", () => { rl.close(); });
    rl.on("close", () => { if (!answered) reject(Object.assign(new Error("初始化已取消"), { code: 5 })); });
    rl.question(question, (answer) => {
      answered = true;
      muted = false;
      rl.close();
      if (hidden) process.stderr.write("\n");
      resolve(answer.trim());
    });
    muted = hidden;
  });
}

async function readAccessCode() {
  if (process.stdin.isTTY) die(1, "--access-code-stdin 需要通过标准输入传入访问码；交互输入请直接运行 bambu init");
  let value = "";
  for await (const chunk of process.stdin) {
    value += chunk;
    if (value.length > 4096) die(2, "访问码输入过长");
  }
  return value.replace(/[\r\n]+$/, "");
}

async function cmdInit(o) {
  if (o.dryRun) die(1, "init 不支持 --dry-run；离线配置请使用 --no-check");
  const file = configPath(o);
  const exists = fs.existsSync(file);
  if (exists && !o.yes) {
    if (!process.stdin.isTTY) die(5, "配置已存在；使用 --yes 明确确认覆盖");
    if ((await prompt("配置已存在，覆盖 " + file + "？输入 yes：")).toLowerCase() !== "yes") die(5, "初始化已取消");
  }
  let previous = {};
  if (exists) { try { previous = readConfig(file); } catch { /* 允许向导修复无效的旧配置。 */ } }
  const value = { version: 1 };
  const fields = [["ip", "打印机 IP"], ["serial", "打印机序列号"], ["model", "型号（P2S/P1S/P1P/X1/X1C/X1E/H2D）"]];
  for (const [key, label] of fields) {
    value[key] = o.opt[key];
    if (!value[key] && process.stdin.isTTY) {
      const fallback = previous[key] || (key === "model" ? "P2S" : "");
      value[key] = await prompt(label + (fallback ? " [" + fallback + "]" : "") + "：") || fallback;
    }
    if (!value[key]) die(1, "非交互初始化需要 --" + key);
  }
  if (o.accessCodeStdin) value.accessCode = await readAccessCode();
  else if (process.stdin.isTTY) value.accessCode = await prompt("打印机访问码（输入隐藏" + (previous.accessCode ? "，回车保留" : "") + "）：", true) || previous.accessCode;
  else die(1, "非交互初始化需要 --access-code-stdin；访问码不接受命令行参数");
  const config = validateConfig(value);
  saveConfig(file, config, exists);
  note("配置已保存：" + file + "（文件权限 600）");
  if (o.noCheck) {
    if (o.json) console.log(JSON.stringify({ ok: true, config: file, checked: false }));
    else console.log("稍后运行 bambu doctor 检查连接，再运行 bambu status。");
    return;
  }
  try {
    await cmdDoctor({ ...o, offline: false, opt: { ...o.opt, config: file }, connectionEnv: configEnv(config) });
  } catch (error) {
    note("配置已保留，连接检查未通过。请确认打印机 LAN 设置、访问码和网络，再运行 bambu doctor。");
    throw error;
  }
}
module.exports = { cmdInit, prompt };
