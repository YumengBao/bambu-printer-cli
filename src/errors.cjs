// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

class CliError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
function die(code, message) { throw new CliError(code, message); }
function note(message) { process.stderr.write(message + "\n"); }
const C = { yellow: "\x1b[33m", green: "\x1b[32m", dim: "\x1b[2m", reset: "\x1b[0m" };
const color = (s, c) => process.stdout.isTTY ? c + s + C.reset : s;
module.exports = { CliError, die, note, C, color };
