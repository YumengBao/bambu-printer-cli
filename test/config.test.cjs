// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { validateConfig, readConfig, saveConfig, configEnv } = require("../src/config.cjs");
const { parse } = require("../src/options.cjs");
const { redact } = require("../src/client.cjs");
const valid = { version: 1, ip: "192.0.2.10", serial: "TEST123", accessCode: "fake-code", model: "P2S" };

test("config validates fields without revealing credentials", () => {
  assert.equal(configEnv(validateConfig(valid)).BAMBU_MODEL, "P1S");
  assert.equal(configEnv(validateConfig({ ...valid, model: "h2d" })).BAMBU_MODEL, "H2D");
  for (const change of [{ ip: "https://host" }, { ip: "999.1.2.3" }, { serial: "" }, { accessCode: "SECRET\nINJECT" }, { version: 2 }, { model: "unsupported" }]) {
    assert.throws(() => validateConfig({ ...valid, ...change }), (e) => e.code === 2 && !e.message.includes("SECRET"));
  }
});

test("config persists privately, refuses accidental overwrite and supports repair", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-config-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "private/config.json");
  saveConfig(file, valid);
  assert.deepEqual(readConfig(file), valid);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal(fs.statSync(path.dirname(file)).mode & 0o777, 0o700);
  assert.throws(() => saveConfig(file, { ...valid, serial: "OTHER" }), { code: 5 });
  assert.equal(readConfig(file).serial, valid.serial);
  saveConfig(file, { ...valid, serial: "OTHER" }, true);
  assert.equal(readConfig(file).serial, "OTHER");
  fs.writeFileSync(file, '{"accessCode":"HIDDEN');
  assert.throws(() => readConfig(file), (e) => e.code === 2 && !e.message.includes("HIDDEN"));
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ["config.json"]);
});

test("arguments reject invalid timeouts and missing values", () => {
  for (const args of [["status", "--timeout", "0"], ["status", "--timeout", "nan"], ["init", "--ip", "--serial", "x"]]) {
    assert.throws(() => parse(args), { code: 1 });
  }
  assert.equal(parse(["status", "--timeout=1000"]).timeout, 1000);
  assert.equal(redact("error fake-code fake-code", "fake-code"), "error [REDACTED] [REDACTED]");
});
