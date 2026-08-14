import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const spec = readFileSync(resolve(root, "SPEC.md"), "utf8");
const registry = JSON.parse(readFileSync(resolve(root, "probes/registry.json"), "utf8"));
const catalog = JSON.parse(readFileSync(resolve(root, "probes/fixtures/catalog.json"), "utf8"));
const failures = [];
const allowedBrowsers = new Set(["firefox", "chrome"]);
const allowedStatuses = new Set(["planned", "implemented", "passed", "failed"]);

function fail(message) {
  failures.push(message);
}

function duplicates(values) {
  const seen = new Set();
  const duplicate = new Set();
  for (const value of values) seen.has(value) ? duplicate.add(value) : seen.add(value);
  return [...duplicate];
}

const specVersion = spec.match(/^\| Version \| ([^|]+) \|$/m)?.[1].trim();
const definitions = new Set([
  ...spec.matchAll(/^- \*\*((?:FR|NFR|SEC|AC)-\d{3})\b/gm),
].map(match => match[1]));
const fixtureIds = catalog.fixtures.map(fixture => fixture.id);
const fixtureSet = new Set(fixtureIds);
const gateIds = registry.gates.map(gate => gate.id);

if (registry.schemaVersion !== 1) fail("registry schemaVersion must be 1");
if (registry.specVersion !== specVersion) fail(`registry specVersion ${registry.specVersion} does not match SPEC.md ${specVersion}`);
for (const id of duplicates(gateIds)) fail(`duplicate gate ID: ${id}`);
for (const id of duplicates(fixtureIds)) fail(`duplicate fixture ID: ${id}`);

for (const [index, fixture] of catalog.fixtures.entries()) {
  if (!/^[a-z][a-z0-9-]+$/.test(fixture.id ?? "")) fail(`fixture ${index + 1} has an invalid ID`);
  if (!["primary", "ats", "analytics"].includes(fixture.origin)) fail(`${fixture.id}: invalid origin`);
  if (!fixture.path?.startsWith("/")) fail(`${fixture.id}: path must be absolute`);
}

for (const [index, gate] of registry.gates.entries()) {
  const label = gate.id ?? `gate ${index + 1}`;
  if (!/^GATE-\d{3}$/.test(gate.id ?? "")) fail(`${label}: invalid gate ID`);
  if (!gate.title?.trim()) fail(`${label}: title is required`);
  if (!Array.isArray(gate.browsers) || gate.browsers.length === 0) fail(`${label}: at least one browser is required`);
  for (const browser of gate.browsers ?? []) if (!allowedBrowsers.has(browser)) fail(`${label}: unsupported browser ${browser}`);
  for (const browser of duplicates(gate.browsers ?? [])) fail(`${label}: duplicate browser ${browser}`);
  if (!Array.isArray(gate.requirements) || gate.requirements.length === 0) fail(`${label}: requirement trace is required`);
  for (const requirement of gate.requirements ?? []) if (!definitions.has(requirement)) fail(`${label}: unresolved requirement ${requirement}`);
  for (const requirement of duplicates(gate.requirements ?? [])) fail(`${label}: duplicate requirement ${requirement}`);
  if (!Array.isArray(gate.fixtures)) fail(`${label}: fixtures must be an array`);
  for (const fixture of gate.fixtures ?? []) if (!fixtureSet.has(fixture)) fail(`${label}: unknown fixture ${fixture}`);
  for (const fixture of duplicates(gate.fixtures ?? [])) fail(`${label}: duplicate fixture ${fixture}`);
  if (!allowedStatuses.has(gate.status)) fail(`${label}: invalid status ${gate.status}`);
}

if (failures.length) {
  for (const failure of failures) console.error(`ERROR: ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Probe registry integrity checks passed (${registry.gates.length} gates, ${catalog.fixtures.length} fixtures).`);
}
