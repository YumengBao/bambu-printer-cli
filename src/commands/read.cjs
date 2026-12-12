// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const { die, note } = require("../errors.cjs");
const { renderSummary } = require("../output.cjs");
const { withClient, call } = require("../client.cjs");

async function cmdStatus(o) {
  const allowed = ["bambu_status", "bambu_temps", "bambu_hms", "bambu_ams"];
  if (o.opt.tool && !allowed.includes(o.opt.tool)) die(1, "status --tool 仅支持 " + allowed.join(", "));
  const tools = o.opt.tool ? [o.opt.tool] : allowed;
  return withClient(o, async (client) => {
    const data = {}, errors = {};
    for (const t of tools) {
      const r = await call(client, o, t, {});
      if (r.ok) data[t] = r.value; else errors[t] = r.error;
    }
    if (Object.keys(errors).length) for (const [k, v] of Object.entries(errors)) note("bambu: " + k + " 失败：" + v);
    if (Object.keys(errors).length) process.exitCode = 3;
    if (o.json) { process.stdout.write(JSON.stringify({ ok: !Object.keys(errors).length, tools: data, errors }, null, 2) + "\n"); return; }
    if (tools.length === 1 && data[tools[0]] !== undefined) { process.stdout.write(JSON.stringify(data[tools[0]], null, 2) + "\n"); return; }
    process.stdout.write(renderSummary(data) + "\n");
  });
}

module.exports = { cmdStatus };
