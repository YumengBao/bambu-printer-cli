// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
const url = args.at(-1);
const repo = "https://github.com/YumengBao/bambu-printer-cli";
fs.appendFileSync(process.env.FETCH_LOG, url + "\n");
if (process.env.FETCH_FAIL === "all") process.exit(22);
if (url === repo + "/releases/latest") {
  if (process.env.FETCH_FAIL === "latest") process.exit(22);
  process.stdout.write(process.env.LATEST_URL || repo + "/releases/tag/v3.0.0");
} else {
  if (!url.startsWith(repo + "/releases/download/v")) throw new Error("Unexpected download URL: " + url);
  if (process.env.FETCH_FAIL === "archive" && url.endsWith(".tar.gz")) process.exit(22);
  fs.copyFileSync(path.join(process.env.FETCH_DIR, path.basename(url)), args[args.indexOf("--output") + 1]);
}
