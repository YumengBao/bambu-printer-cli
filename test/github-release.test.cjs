// Copyright 2026 ByteDance Ltd.
// SPDX-License-Identifier: Apache-2.0
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readRelease } = require("../scripts/github-release.cjs");
test("draft lookup uses gh's draft-aware lookup and retains asset digests", () => {
  const draft = { databaseId: 123, isDraft: true, assets: [{ name: "cli.tgz", size: 10, digest: "sha256:fixture" }] };
  const result = readRelease("owner/repo", "v1.0.0-beta.1", (cmd, args) => {
    assert.equal(cmd, "gh");
    assert.deepEqual(args, ["release", "view", "v1.0.0-beta.1", "--repo", "owner/repo", "--json", "databaseId,isDraft,assets"]);
    return { status: 0, stdout: JSON.stringify(draft), stderr: "" };
  });
  assert.deepEqual(result, draft);
});
test("missing release is distinct from authentication and network failures", () => {
  assert.equal(readRelease("owner/repo", "v1.0.0", () => ({ status: 1, stdout: "", stderr: "release not found\n" })), null);
  for (const stderr of ["HTTP 401: Bad credentials", "connection timed out", "HTTP 403: Forbidden"]) {
    assert.throws(() => readRelease("owner/repo", "v1.0.0", () => ({ status: 1, stdout: "", stderr })), /无法查询/);
  }
});
test("release lookup preserves published state and rejects incomplete responses", () => {
  const published = { databaseId: 123, isDraft: false, assets: [] };
  assert.equal(readRelease("owner/repo", "v1.0.0", () => ({ status: 0, stdout: JSON.stringify(published) })).isDraft, false);
  assert.throws(() => readRelease("owner/repo", "v1.0.0", () => ({ status: 0, stdout: "{}" })), /必要字段/);
});
