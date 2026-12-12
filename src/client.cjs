// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { die } = require("./errors.cjs");
const { connectionEnv } = require("./config.cjs");
const { version } = require("../package.json");

function resolveServer() {
  let server;
  try { server = process.env.BAMBU_MCP_SERVER || require.resolve("bambu-mcp"); }
  catch { die(2, "找不到包内 bambu-mcp，请重新安装 bambu-cli 安装包"); }
  if (!fs.existsSync(server)) die(2, "找不到 bambu-mcp 入口：" + server);
  return server;
}

function sdkModules() {
  const override = process.env.BAMBU_MCP_SDK;
  try {
    return {
      ...require(override ? path.join(override, "client/index.js") : "@modelcontextprotocol/sdk/client/index.js"),
      ...require(override ? path.join(override, "client/stdio.js") : "@modelcontextprotocol/sdk/client/stdio.js"),
    };
  } catch { die(2, "无法加载 MCP SDK，请重新安装 bambu-cli 或检查 BAMBU_MCP_SDK"); }
}

function redact(text, secret) {
  return secret ? String(text).split(secret).join("[REDACTED]") : String(text);
}

async function withClient(o, fn) {
  const serverPath = resolveServer();
  const config = connectionEnv(o, !!o.offline);
  const { Client, StdioClientTransport } = sdkModules();
  // 只继承 MCP 所需配置，避免把当前 shell 的其他服务凭据传给子进程。
  const env = Object.fromEntries(Object.entries(process.env).filter(([key, value]) =>
    value !== undefined && (key.startsWith("BAMBU_") || key === "SLICER_BIN"),
  ));
  const transport = new StdioClientTransport({ command: process.execPath,
    args: [serverPath], env: { ...env, ...config }, stderr: "pipe" });
  const client = new Client({ name: "bambu-cli", version }, { capabilities: {} });
  const secret = config.BAMBU_ACCESS_CODE || env.BAMBU_ACCESS_CODE;
  client.bambuRedact = (text) => redact(text, secret);
  if (transport.stderr) {
    // 始终读取 stderr 防止子进程写满管道；按行脱敏避免跨数据块泄露访问码。
    const lines = require("node:readline").createInterface({ input: transport.stderr });
    lines.on("line", (line) => {
      if (o.debug) process.stderr.write(client.bambuRedact(line) + "\n");
    });
  }
  const onSignal = () => { void client.close(); };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  try {
    try {
      await client.connect(transport, { timeout: Math.min(o.timeout, 30000) });
    } catch (error) { die(4, "无法启动 bambu-mcp：" + client.bambuRedact(error.message)); }
    return await fn(client);
  } finally {
    await client.close().catch(() => {});
    await transport.close().catch(() => {});
    process.removeListener("SIGINT", onSignal);
    process.removeListener("SIGTERM", onSignal);
  }
}

function parseText(res) {
  const raw = (res.content || []).filter((item) => item.type === "text").map((item) => item.text).join("\n");
  try { return { value: JSON.parse(raw), raw }; } catch { return { value: null, raw }; }
}

async function call(client, o, name, args = {}) {
  const clean = client.bambuRedact || String;
  try {
    const res = await client.callTool({ name, arguments: args }, undefined, { timeout: o.timeout });
    const parsed = parseText(res);
    if (res.isError) return { ok: false, error: clean(parsed.raw || "MCP 工具执行失败").slice(0, 500) };
    return { ok: true, value: parsed.value !== null ? parsed.value : parsed.raw };
  } catch (error) { return { ok: false, error: clean(error.message) }; }
}

async function callOrDie(client, o, name, args) {
  const result = await call(client, o, name, args);
  if (!result.ok) die(3, name + " 失败：" + result.error);
  return result.value;
}
module.exports = { resolveServer, sdkModules, withClient, call, callOrDie, redact };
