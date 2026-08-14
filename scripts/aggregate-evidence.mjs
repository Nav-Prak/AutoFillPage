import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deriveGateStatus, evidenceErrors } from "../probes/lib/aggregate.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const evidenceRoot = resolve(root, process.argv[2] ?? "probe-results");
const registry = JSON.parse(readFileSync(resolve(root, "probes/registry.json"), "utf8"));
const failures = [];

function jsonFiles(directory) {
  if (!existsSync(directory)) return [];
  const result = [];
  for (const entry of readdirSync(directory)) {
    const path = resolve(directory, entry);
    if (statSync(path).isDirectory()) result.push(...jsonFiles(path));
    else if (entry.endsWith(".json")) result.push(path);
  }
  return result;
}

const records = jsonFiles(evidenceRoot).map(path => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    failures.push(`${path}: ${error.message}`);
    return null;
  }
}).filter(Boolean);

for (const gate of registry.gates) {
  const gateRecords = records.filter(record => record.gateId === gate.id);
  for (const record of gateRecords) failures.push(...evidenceErrors(gate, record));
  const status = deriveGateStatus(gate, gateRecords, { probeImplemented: Boolean(gate.probe) });
  console.log(`${gate.id}\t${status}\t${gateRecords.length} evidence record(s)`);
}

if (failures.length) {
  failures.forEach(failure => console.error(`ERROR: ${failure}`));
  process.exitCode = 1;
}
