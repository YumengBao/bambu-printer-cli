// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { saveConfig } = require("../src/config.cjs");
const cli = path.resolve(__dirname, "../bin/bambu.cjs");
const fixture = path.join(__dirname, "fixtures/mcp.cjs");

function setup(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-cli-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: home, BAMBU_MCP_SERVER: fixture };
  const file = path.join(home, ".config/bambu/config.json");
  const run = (args, input, extra = {}) => spawnSync(process.execPath, [cli, ...args], {
    env: { ...env, ...extra }, input, encoding: "utf8", timeout: 15000,
  });
  const configure = (ip = "192.0.2.10") => saveConfig(file, { version: 1, ip, serial: "TEST123", accessCode: "test-secret", model: "P2S" }, fs.existsSync(file));
  const calls = () => fs.existsSync(path.join(home, "calls.jsonl")) ? fs.readFileSync(path.join(home, "calls.jsonl"), "utf8").trim().split("\n").map(JSON.parse) : [];
  return { home, file, run, configure, calls };
}

test("fresh install has version/help and actionable missing-config error", (t) => {
  const { run } = setup(t);
  assert.equal(run(["--version"]).status, 0);
  assert.match(run(["--help"]).stdout, /bambu init/);
  const missing = run(["status"]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /bambu init/);
});

test("init persists config, checks read-only status and protects overwrite", (t) => {
  const { run, file, calls } = setup(t);
  const args = ["init", "--ip", "192.0.2.10", "--serial", "TEST123", "--model", "P2S", "--access-code-stdin", "--json"];
  const result = run(args, "test-secret\n");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).printerState, "IDLE");
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal((result.stdout + result.stderr).includes("test-secret"), false);
  assert.deepEqual(calls().map((x) => x.name), ["bambu_status"]);
  assert.equal(calls()[0].model, "P1S");
  assert.equal(run(args, "new-secret\n").status, 5);
  assert.equal(run([...args, "--yes", "--no-check"], "new-secret\n").status, 0);
  assert.equal(JSON.parse(fs.readFileSync(file)).accessCode, "new-secret");
});

test("init keeps configuration after connection failure and does not report success", (t) => {
  const { run, file } = setup(t);
  const result = run(["init", "--ip", "192.0.2.99", "--serial", "TEST", "--model", "P2S", "--access-code-stdin"], "test-secret\n");
  assert.equal(result.status, 3, result.stderr);
  assert.ok(fs.existsSync(file));
  assert.match(result.stderr, /配置已保留/);
  assert.equal(result.stderr.includes("test-secret"), false);
});

test("JSON status failures are nonzero and secrets are redacted", (t) => {
  const { run, configure } = setup(t);
  configure("192.0.2.99");
  const result = run(["status", "--tool", "bambu_status", "--json"]);
  assert.equal(result.status, 3, result.stderr);
  assert.equal(JSON.parse(result.stdout).ok, false);
  assert.equal((result.stdout + result.stderr).includes("test-secret"), false);
});

test("timed out MCP calls return failure and release child process", (t) => {
  const { run, configure } = setup(t);
  configure("192.0.2.98");
  const result = run(["status", "--tool", "bambu_status", "--timeout", "800", "--json"]);
  assert.equal(result.status, 3, result.stderr);
  assert.equal(result.error, undefined);
});

test("dry-run does not send light/speed/print commands and print requires confirmation", (t) => {
  const { run, configure, calls } = setup(t);
  configure();
  for (const args of [["light", "off"], ["speed", "2"], ["print", "test.gcode.3mf", "--no-ams"]]) {
    const result = run([...args, "--dry-run"]);
    assert.equal(result.status, 0, result.stderr);
  }
  assert.ok(calls().every((x) => ["bambu_status", "bambu_list_files"].includes(x.name)));
  assert.equal(run(["print", "test.gcode.3mf", "--no-ams"]).status, 5);
  assert.equal(run(["stop"]).status, 5);
  assert.ok(!calls().some((x) => x.name === "bambu_print_file"));
});

test("control commands dispatch through MCP and print refuses busy/missing file", (t) => {
  const { run, configure, calls } = setup(t);
  configure();
  for (const args of [["light", "off"], ["speed", "2"], ["pause"], ["resume"], ["print", "test.gcode.3mf", "--no-ams", "--yes"]]) {
    const result = run(args);
    assert.equal(result.status, 0, result.stderr);
  }
  const print = calls().find((x) => x.name === "bambu_print_file");
  assert.deepEqual(print.args, { remoteName: "test.gcode.3mf", useAms: false });
  assert.equal(run(["print", "missing.3mf", "--no-ams", "--yes"]).status, 6);
  configure("192.0.2.97");
  assert.equal(run(["print", "test.gcode.3mf", "--no-ams", "--yes"]).status, 6);
});

test("explicit config takes precedence over legacy env and old env remains supported", (t) => {
  const { run, home, configure, file, calls } = setup(t);
  configure();
  const legacy = path.join(home, "legacy.env");
  fs.writeFileSync(legacy, "BAMBU_IP=192.0.2.99\nBAMBU_SERIAL=LEGACY\nBAMBU_MODEL=P1S\nBAMBU_ACCESS_CODE=test-secret\n");
  assert.equal(run(["status", "--tool", "bambu_status"], undefined, { BAMBU_ENV_FILE: legacy }).status, 3);
  assert.equal(run(["doctor", "--config", file], undefined, { BAMBU_ENV_FILE: legacy }).status, 0);
  assert.equal(calls().at(-1).ip, "192.0.2.10");
});

test("MCP handshake timeout exits and closes an unresponsive child", (t) => {
  const { run } = setup(t);
  const result = run(["doctor", "--offline", "--timeout", "400"], undefined, {
    BAMBU_MCP_SERVER: path.join(__dirname, "fixtures/stalled-mcp.cjs"),
  });
  assert.equal(result.status, 4, result.stderr);
  assert.equal(result.error, undefined);
});

test("debug startup logs redact a secret split across writes", (t) => {
  const { run, configure } = setup(t);
  configure();
  const result = run(["doctor", "--debug"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /\[REDACTED\]/);
  assert.equal(result.stderr.includes("test-secret"), false);
});

test("status --tool cannot bypass confirmation by calling a control tool", (t) => {
  const { run, configure, calls } = setup(t);
  configure();
  assert.equal(run(["status", "--tool", "bambu_stop"]).status, 1);
  assert.deepEqual(calls(), []);
});
