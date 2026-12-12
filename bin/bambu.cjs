#!/usr/bin/env node
// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error("bambu: 需要 Node.js 22 或以上版本");
  process.exitCode = 2;
} else {
  require("../src/cli.cjs").main().catch((error) => {
    console.error("bambu: " + error.message);
    process.exitCode = Number.isInteger(error.code) ? error.code : 1;
  });
}
