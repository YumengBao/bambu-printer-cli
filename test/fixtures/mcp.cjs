// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const { z } = require("zod");
const server = new McpServer({ name: "bambu-test", version: "1.0.0" });
const responses = {
  bambu_status: { state: "IDLE", percent: 0 },
  bambu_temps: { nozzleC: 23, bedC: 22 },
  bambu_hms: { hms: [] },
  bambu_ams: { units: [{ id: 0, slots: [{ slot: 0, type: "PLA", colorHex: "#ffffff" }] }] },
  bambu_list_files: { files: ["test.gcode.3mf"] },
};
const schemas = {
  bambu_print_file: { remoteName: z.string(), useAms: z.boolean(), amsMapping: z.array(z.number()).optional() },
  bambu_upload: { localPath: z.string(), remoteName: z.string() },
  bambu_light: { mode: z.enum(["on", "off", "flashing"]) },
  bambu_set_speed: { level: z.number() },
};
for (const name of [...Object.keys(responses), ...Object.keys(schemas), "bambu_pause", "bambu_resume", "bambu_stop"]) {
  server.tool(name, name, schemas[name] || {}, async (args) => {
    fs.appendFileSync(path.join(process.env.HOME, "calls.jsonl"), JSON.stringify({ name, args, ip: process.env.BAMBU_IP, model: process.env.BAMBU_MODEL }) + "\n");
    if (process.env.BAMBU_IP === "192.0.2.99") return { isError: true, content: [{ type: "text", text: "Test failure " + process.env.BAMBU_ACCESS_CODE }] };
    if (process.env.BAMBU_IP === "192.0.2.98") await new Promise((resolve) => setTimeout(resolve, 10000));
    const result = name === "bambu_status" && process.env.BAMBU_IP === "192.0.2.97" ? { state: "RUNNING" } : responses[name] || { accepted: true };
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  });
}
const code = process.env.BAMBU_ACCESS_CODE || "";
process.stderr.write("test diagnostic " + code.slice(0, 4));
process.stderr.write(code.slice(4) + "\n");
server.connect(new StdioServerTransport());
