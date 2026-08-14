import assert from "node:assert/strict";
import test from "node:test";
import { createEvidence, createRunId, resolveRunDirectory } from "../lib/evidence.mjs";

test("run directories are unique and commit-scoped", () => {
  const first = createRunId(new Date("2026-08-14T00:00:00.000Z"));
  const second = createRunId(new Date("2026-08-14T00:00:00.000Z"));
  assert.notEqual(first, second);
  const directory = resolveRunDirectory("probe-results", { commit: "A".repeat(40), runId: first });
  assert.ok(directory.endsWith(`a${"a".repeat(39)}\\${first}`) || directory.endsWith(`a${"a".repeat(39)}/${first}`));
});

test("evidence records normalize reproducibility metadata", () => {
  const evidence = createEvidence({
    gateId: "GATE-008",
    result: "passed",
    commit: "A".repeat(40),
    browser: { name: "firefox", version: "144.0" },
    os: "test-os",
    extensionArtifactSha256: "b".repeat(64),
    fixtureIds: ["ats-frame", "mixed-frame-host", "ats-frame"],
    startedAt: "2026-08-14T00:00:00.000Z",
    finishedAt: "2026-08-14T00:00:01.000Z",
  });
  assert.equal(evidence.commit, "a".repeat(40));
  assert.deepEqual(evidence.fixtureIds, ["ats-frame", "mixed-frame-host"]);
});

test("evidence records reject incomplete or unordered runs", () => {
  assert.throws(() => createEvidence({ gateId: "GATE-X", result: "passed" }), /gateId/);
  assert.throws(() => createEvidence({
    gateId: "GATE-001",
    result: "passed",
    commit: "a".repeat(40),
    browser: { name: "chrome", version: "1" },
    os: "test-os",
    extensionArtifactSha256: "b".repeat(64),
    startedAt: "2026-08-14T00:00:02.000Z",
    finishedAt: "2026-08-14T00:00:01.000Z",
  }), /timestamps/);
});
