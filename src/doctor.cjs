// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const { withClient, resolveServer, callOrDie } = require("./client.cjs");
const { die } = require("./errors.cjs");
const { configPath } = require("./config.cjs");
const { version } = require("../package.json");

async function cmdDoctor(o) {
  const result = { ok: true, version, node: process.versions.node,
    server: resolveServer(), config: configPath(o), mode: o.offline ? "offline" : "online" };
  await withClient(o, async (client) => {
    const names = new Set();
    let cursor;
    do {
      const list = await client.listTools(cursor ? { cursor } : {}, { timeout: o.timeout });
      for (const tool of list.tools) names.add(tool.name);
      cursor = list.nextCursor;
    } while (cursor);
    if (!names.has("bambu_status")) die(3, "MCP 未提供 bambu_status；请检查 BAMBU_DISABLED_TOOLS 或自定义 MCP");
    result.tools = names.size;
    if (!o.offline) {
      const status = await callOrDie(client, o, "bambu_status", {});
      if (!status?.state || status.state === "UNKNOWN") die(3, "已连接 MCP，但打印机尚未报告有效状态；请检查网络和设备");
      result.printerState = status.state;
    }
  });
  if (o.json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log("CLI、Node.js 和 MCP 工具检查通过（" + result.tools + " 个工具）");
    console.log(o.offline ? "离线检查完成，未连接打印机。" : "打印机连接正常，状态：" + result.printerState);
  }
  return result;
}
module.exports = { cmdDoctor };
