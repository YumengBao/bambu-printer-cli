// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";

function out(o, value, human) {
  if (o.json) process.stdout.write(JSON.stringify({ ok: true, ...(typeof value === "object" ? value : { value }) }, null, 2) + "\n");
  else if (human) process.stdout.write(human + "\n");
}

/* ---------------- 渲染 ---------------- */

function fmtTemp(label, cur, target) {
  if (cur === null || cur === undefined) return label + ": 未上报";
  return label + ": " + cur + " °C（目标 " + (target === null || target === undefined ? "-" : target) + " °C）";
}

function renderSummary(d) {
  const L = [];
  const st = d.bambu_status, tp = d.bambu_temps, hms = d.bambu_hms, ams = d.bambu_ams;
  if (st) {
    L.push("状态: " + (st.state ?? "未知") + "  " + (st.percent ?? "?") + "%  层 " +
      (st.layer ?? "?") + "/" + (st.totalLayers ?? "?") + "  剩余 " + (st.remainingMin ?? "?") + " 分钟");
    if (st.subtask) L.push("任务: " + st.subtask);
    let line = "SD 卡: " + (st.sdcard && st.sdcard.state ? st.sdcard.state : "未知");
    if (st.storage && st.storage.internal) {
      const i = st.storage.internal;
      line += "  内部存储: 剩余 " + Math.round(i.freeKb / 1024) + " / " + Math.round(i.totalKb / 1024) + " MB";
    }
    L.push(line);
  }
  if (tp) L.push(fmtTemp("喷嘴", tp.nozzleC, tp.nozzleTargetC) + "  " + fmtTemp("热床", tp.bedC, tp.bedTargetC) + "  " + fmtTemp("腔体", tp.chamberC, null));
  if (hms) {
    const list = hms.hms || [];
    if (!list.length) L.push("HMS 告警: 无");
    else { L.push("HMS 告警: " + list.length + " 条"); for (const h of list) L.push("  - " + h.code + "  " + (h.message || "（无描述）")); }
  }
  if (ams && Array.isArray(ams.units)) {
    for (const u of ams.units) {
      L.push("AMS " + u.id + ": 湿度档 " + (u.humidity ?? "?") + "  温度 " + (u.tempC ?? "?") + " °C");
      for (const s of (u.slots || [])) {
        const idx = Number(s.slot) + 1;
        const label = "  A" + idx + " (零基 " + s.slot + ")";
        if (!s.type) L.push(label + ": 空");
        else L.push(label + ": " + s.type + " " + (s.colorHex || "-") + "  " + (s.nozzleMinC ?? "?") + "-" + (s.nozzleMaxC ?? "?") + " °C" + (s.active ? "  [活动槽]" : ""));
      }
    }
    L.push("活动槽: " + (ams.activeSlot === 255 || ams.activeSlot === undefined ? "无（255）" : ams.activeSlot));
  }
  return L.join("\n");
}

module.exports = { out, renderSummary };
