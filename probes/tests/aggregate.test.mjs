import assert from "node:assert/strict";
import test from "node:test";
import { deriveGateStatus, evidenceErrors } from "../lib/aggregate.mjs";

const gate = {
  id: "GATE-003",
  browsers: ["firefox", "chrome"],
  fixtures: ["native-form"],
  requiredChecks: ["action", "shortcut", "blocked", "rebound"],
  probe: "probes/gate-003/run.mjs",
};

function record(browser, result, finishedAt = "2026-08-14T00:00:00.000Z") {
  const failed = result === "failed" ? "action" : null;
  return {
    schemaVersion: 1,
    gateId: gate.id,
    result,
    commit: "a".repeat(40),
    browser: { name: browser, version: "1" },
    extensionArtifactSha256: "b".repeat(64),
    fixtureIds: ["native-form"],
    finishedAt,
    checks: gate.requiredChecks.map(id => ({ id, status: id === failed ? "failed" : "passed" })),
  };
}

test("aggregate status is derived rather than asserted", () => {
  assert.equal(deriveGateStatus({ ...gate, probe: undefined }, []), "planned");
  assert.equal(deriveGateStatus(gate, []), "implemented");
  assert.equal(deriveGateStatus(gate, [record("firefox", "passed")]), "implemented");
  assert.equal(deriveGateStatus(gate, [record("firefox", "passed"), record("chrome", "passed")]), "passed");
  assert.equal(deriveGateStatus(gate, [record("firefox", "failed"), record("chrome", "passed")]), "failed");
});

test("latest qualifying browser evidence wins", () => {
  const oldFailure = record("firefox", "failed", "2026-08-14T00:00:00.000Z");
  const newPass = record("firefox", "passed", "2026-08-14T00:01:00.000Z");
  assert.equal(deriveGateStatus(gate, [oldFailure, newPass, record("chrome", "passed")]), "passed");
});

test("evidence must cover every required check and fixture", () => {
  const incomplete = record("firefox", "passed");
  incomplete.checks.pop();
  assert.ok(evidenceErrors(gate, incomplete).some(error => error.includes("missing check rebound")));
  assert.ok(evidenceErrors(gate, incomplete).some(error => error.includes("does not match checks")));
});
