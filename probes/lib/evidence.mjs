import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";

const results = new Set(["passed", "failed", "inconclusive"]);

export function createRunId(now = new Date()) {
  if (!Number.isFinite(now.valueOf())) throw new Error("A valid run timestamp is required");
  return `${now.toISOString().replace(/[:.]/g, "-")}-${randomUUID()}`;
}

export function resolveRunDirectory(root, { commit, runId = createRunId() }) {
  if (!/^[0-9a-f]{40}$/i.test(commit ?? "")) throw new Error("A full commit SHA is required");
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(runId)) throw new Error("Invalid runId");
  return resolve(root, commit.toLowerCase(), runId);
}

export function createEvidence(input) {
  if (!/^GATE-\d{3}$/.test(input.gateId ?? "")) throw new Error("Invalid gateId");
  if (!results.has(input.result)) throw new Error("Invalid result");
  if (!input.browser?.name || !input.browser?.version) throw new Error("Browser name and version are required");
  if (!input.commit || !/^[0-9a-f]{40}$/i.test(input.commit)) throw new Error("A full commit SHA is required");
  if (!input.os?.trim()) throw new Error("Operating-system metadata is required");
  if (!/^[0-9a-f]{64}$/i.test(input.extensionArtifactSha256 ?? "")) {
    throw new Error("A SHA-256 extension artifact digest is required");
  }
  const checks = input.checks ?? [];
  if (!Array.isArray(checks)) throw new Error("Evidence checks must be an array");
  const checkIds = new Set();
  for (const check of checks) {
    if (!/^[a-z][a-z0-9-]+$/.test(check?.id ?? "")) throw new Error("Invalid evidence check ID");
    if (!new Set(["passed", "failed", "inconclusive"]).has(check.status)) throw new Error(`Invalid status for ${check.id}`);
    if (checkIds.has(check.id)) throw new Error(`Duplicate evidence check: ${check.id}`);
    checkIds.add(check.id);
  }
  const startedAt = new Date(input.startedAt);
  const finishedAt = new Date(input.finishedAt);
  if (!Number.isFinite(startedAt.valueOf()) || !Number.isFinite(finishedAt.valueOf()) || finishedAt < startedAt) {
    throw new Error("Valid ordered timestamps are required");
  }
  return {
    schemaVersion: 1,
    gateId: input.gateId,
    result: input.result,
    commit: input.commit.toLowerCase(),
    sourceDirty: input.sourceDirty === true,
    browser: { name: input.browser.name, version: input.browser.version },
    os: input.os,
    extensionArtifactSha256: input.extensionArtifactSha256.toLowerCase(),
    fixtureIds: [...new Set(input.fixtureIds ?? [])].sort(),
    checks,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    observations: input.observations ?? [],
    artifacts: input.artifacts ?? [],
  };
}

export async function writeEvidence(directory, evidence) {
  const targetDirectory = resolve(directory);
  await mkdir(targetDirectory, { recursive: true });
  const browser = evidence.browser.name.replace(/[^a-z0-9.-]/gi, "-").toLowerCase();
  const target = resolve(targetDirectory, `${evidence.gateId}-${browser}.json`);
  if (!target.startsWith(`${targetDirectory}\\`) && !target.startsWith(`${targetDirectory}/`)) {
    throw new Error("Evidence path escaped its output directory");
  }
  await writeFile(target, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  return target;
}
