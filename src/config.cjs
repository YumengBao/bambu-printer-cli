// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { parseEnv } = require("node:util");
const { randomUUID } = require("node:crypto");
const { die } = require("./errors.cjs");

function configPath(o = {}) {
  return path.resolve(o.opt?.config || process.env.BAMBU_CONFIG || path.join(
    process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "bambu", "config.json",
  ));
}

function validateConfig(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) die(2, "打印机配置必须是 JSON 对象");
  if (value.version !== 1) die(2, "不支持的配置格式版本；请运行 bambu init");
  const { ip, serial, accessCode } = value;
  if (typeof ip !== "string" || !net.isIP(ip)) die(2, "打印机 IP 必须是有效的 IPv4 或 IPv6 地址");
  if (typeof serial !== "string" || !/^[A-Za-z0-9-]+$/.test(serial)) die(2, "打印机序列号不能为空且只能包含字母、数字或连字符");
  if (typeof accessCode !== "string" || !accessCode || /[\s\x00-\x1f\x7f]/.test(accessCode)) die(2, "访问码不能为空或包含空白、控制字符");
  const model = typeof value.model === "string" ? value.model.toUpperCase() : "";
  if (!["P1S", "P1P", "P2S", "X1", "X1C", "X1E", "H2D"].includes(model)) {
    die(2, "型号请选择 P1S/P1P/P2S/X1/X1C/X1E/H2D；其他型号尚未适配本包的 MCP");
  }
  return { version: 1, ip, serial, accessCode, model };
}

function readConfig(file = configPath()) {
  let value;
  try { value = JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (error) {
    if (error.code === "ENOENT") die(2, "尚未配置打印机，请运行 bambu init（配置路径：" + file + "）");
    // JSON 解析错误可能包含原始访问码，因此只输出文件位置。
    die(2, "无法读取配置 JSON：" + file);
  }
  return validateConfig(value);
}

function saveConfig(file, value, overwrite = false) {
  const config = validateConfig(value);
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const temp = path.join(dir, ".bambu-" + randomUUID() + ".tmp");
  try {
    fs.writeFileSync(temp, JSON.stringify(config, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    if (overwrite) fs.renameSync(temp, file);
    else fs.linkSync(temp, file);
  } catch (error) {
    if (error.code === "EEXIST") die(5, "配置已存在；重新运行 bambu init 并确认覆盖，或显式使用 --yes");
    die(2, "无法保存配置文件：" + file + "（" + (error.code || "IO_ERROR") + "）");
  } finally {
    fs.rmSync(temp, { force: true });
  }
  return file;
}

function configEnv(config) {
  return {
    BAMBU_IP: config.ip,
    BAMBU_SERIAL: config.serial,
    BAMBU_ACCESS_CODE: config.accessCode,
    // 上游 bambu-js 只识别 P1S/H2D；P2S 和 X1 系列使用 P1S 协议。
    BAMBU_MODEL: config.model === "H2D" ? "H2D" : "P1S",
  };
}

function connectionEnv(o, optional = false) {
  if (o.connectionEnv) return o.connectionEnv;
  // 显式指定 JSON 配置时，不让旧环境文件悄悄覆盖刚保存的打印机。
  const legacy = !o.opt?.config && !process.env.BAMBU_CONFIG && process.env.BAMBU_ENV_FILE;
  if (legacy) {
    let env;
    try { env = parseEnv(fs.readFileSync(legacy, "utf8")); }
    catch { die(2, "无法读取 BAMBU_ENV_FILE 指定的文件"); }
    const config = validateConfig({ version: 1, ip: env.BAMBU_IP, serial: env.BAMBU_SERIAL,
      accessCode: env.BAMBU_ACCESS_CODE, model: env.BAMBU_MODEL || "P1S" });
    return { ...Object.fromEntries(Object.entries(env).filter(([key]) => key.startsWith("BAMBU_") || key === "SLICER_BIN")), ...configEnv(config) };
  }
  const file = configPath(o);
  if (optional && !fs.existsSync(file)) return {};
  return configEnv(readConfig(file));
}

module.exports = { configPath, validateConfig, readConfig, saveConfig, configEnv, connectionEnv };
