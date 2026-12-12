// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { die, note } = require("../errors.cjs");
const { out } = require("../output.cjs");
const { withClient, callOrDie } = require("../client.cjs");
const { requireYes, audit, preflightRefuse, BUSY_STATES } = require("../safety.cjs");

async function cmdFiles(o) {
  const dir = o.pos[1];
  return withClient(o, async (client) => {
    const v = await callOrDie(client, o, "bambu_list_files", dir ? { dir } : {});
    if (o.json) { process.stdout.write(JSON.stringify(v, null, 2) + "\n"); return; }
    const files = v.files || [];
    process.stdout.write("目录: " + (dir || "(upload 缓存根)") + "  文件数: " + files.length +
      "  合计: " + Math.round((v.totalBytes || 0) / 1024) + " KB\n");
    for (const e of (v.entries || [])) {
      if (e.dir) continue;
      process.stdout.write("  " + e.name + "  " + Math.round((e.bytes || 0) / 1024) + " KB  " + (e.modified || "") + "\n");
    }
  });
}

async function cmdUpload(o) {
  const local = o.pos[1];
  if (!local) die(1, "用法: bambu upload <本地文件> [--name 远端名]");
  if (!fs.existsSync(local)) die(1, "本地文件不存在: " + local);
  const stat = fs.statSync(local);
  const remote = o.opt.name || path.basename(local);
  await requireYes(o, "上传 " + path.basename(local) + " (" + Math.round(stat.size / 1024) + " KB) → 打印机:" + remote);
  if (o.dryRun) { note("bambu: [dry-run] 未上传。计划: bambu_upload localPath=" + local + " remoteName=" + remote); return; }
  return withClient(o, async (client) => {
    const v = await callOrDie(client, o, "bambu_upload", { localPath: path.resolve(local), remoteName: remote });
    audit(o, { cmd: "upload", local, remote, result: v });
    out(o, { uploaded: v }, "已上传: " + JSON.stringify(v));
  });
}
async function cmdDelete(o) {
  const remote = o.pos[1];
  if (!remote) die(1, "用法: bambu delete <remoteName>");
  const st = await withClient(o, (c) => callOrDie(c, o, "bambu_status", {}));
  const state = String((st || {}).state || "").toUpperCase();
  const sub = (st || {}).subtask;
  if (BUSY_STATES.includes(state) && sub && String(remote).includes(sub)) {
    preflightRefuse(o, "文件 " + remote + " 是当前正在打印的任务（" + sub + "）");
  }
  await requireYes(o, "永久删除打印机上的 " + remote + "（不可恢复）");
  if (o.dryRun) { note("bambu: [dry-run] 未删除。计划: bambu_delete_file remoteName=" + remote); return; }
  return withClient(o, async (client) => {
    const v = await callOrDie(client, o, "bambu_delete_file", { remoteName: remote });
    audit(o, { cmd: "delete", remote, result: v });
    out(o, { deleted: remote, result: v }, "已删除: " + remote + "  " + JSON.stringify(v));
  });
}

async function cmdDownload(o) {
  const [remote, local] = [o.pos[1], o.pos[2]];
  if (!remote || !local) die(1, "用法: bambu download <remoteName> <localPath>");
  return withClient(o, async (client) => {
    const v = await callOrDie(client, o, "bambu_download_file", { remoteName: remote, localPath: path.resolve(local) });
    out(o, { downloaded: v }, "已下载: " + JSON.stringify(v));
  });
}

async function cmdSnapshot(o) {
  const p = o.pos[1];
  return withClient(o, async (client) => {
    const v = await callOrDie(client, o, "bambu_snapshot", p ? { outputPath: path.resolve(p) } : {});
    out(o, { snapshot: v }, "已抓图: " + JSON.stringify(v));
  });
}

module.exports = { cmdFiles, cmdUpload, cmdDelete, cmdDownload, cmdSnapshot };
