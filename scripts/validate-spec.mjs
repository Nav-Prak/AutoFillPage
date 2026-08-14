import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const spec = readFileSync(resolve(root, "SPEC.md"), "utf8");
const readme = readFileSync(resolve(root, "README.md"), "utf8");
const failures = [];

function matches(text, pattern, group = 0) {
  return [...text.matchAll(pattern)].map((match) => match[group]);
}

function duplicates(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].filter(([, count]) => count > 1).map(([value]) => value);
}

function requireCondition(condition, message) {
  if (!condition) failures.push(message);
}

function checkMarkdown(name, text) {
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (/[ \t]+$/.test(line)) failures.push(`${name}:${index + 1}: trailing whitespace`);
    if (line.includes("\t")) failures.push(`${name}:${index + 1}: tab character`);
  });

  const headings = lines
    .map((line, index) => ({ index, level: line.match(/^(#{1,6})\s/)?.[1].length }))
    .filter(({ level }) => level !== undefined);
  requireCondition(headings.filter(({ level }) => level === 1).length === 1,
    `${name}: expected exactly one level-1 heading`);
  for (let index = 1; index < headings.length; index += 1) {
    requireCondition(headings[index].level <= headings[index - 1].level + 1,
      `${name}:${headings[index].index + 1}: heading level skips from ${headings[index - 1].level} to ${headings[index].level}`);
  }
}

const requirementDefinitions = matches(
  spec,
  /^- \*\*((?:FR|NFR|SEC)-\d{3})\b/gm,
  1,
);
const acceptanceDefinitions = matches(spec, /^- \*\*(AC-\d{3})\b/gm, 1);
const decisionDefinitions = matches(spec, /^\| (D-\d{3}) \|/gm, 1);
const definitions = [
  ...requirementDefinitions,
  ...acceptanceDefinitions,
  ...decisionDefinitions,
];
const references = matches(spec, /\b(?:(?:FR|NFR|SEC|AC|D)-\d{3})\b/g);
const definitionSet = new Set(definitions);
const duplicateDefinitions = duplicates(definitions);
const unresolvedReferences = [...new Set(references.filter((id) => !definitionSet.has(id)))];
const semanticKeys = matches(
  spec,
  /^\| `([a-z][A-Za-z0-9]*(?:\.[a-z][A-Za-z0-9]*)+)` \|/gm,
  1,
);
const duplicateSemanticKeys = duplicates(semanticKeys);
const codeFenceCount = matches(spec, /^```/gm).length;
const specVersion = spec.match(/^\| Version \| ([^|]+) \|$/m)?.[1].trim();
const readmeVersion = readme.match(/Specification v([0-9]+\.[0-9]+\.[0-9]+)/)?.[1];

requireCondition(definitions.length > 0, "SPEC.md: no normative definitions found");
requireCondition(duplicateDefinitions.length === 0,
  `SPEC.md: duplicate normative definitions: ${duplicateDefinitions.join(", ")}`);
requireCondition(unresolvedReferences.length === 0,
  `SPEC.md: unresolved normative references: ${unresolvedReferences.join(", ")}`);
requireCondition(duplicateSemanticKeys.length === 0,
  `SPEC.md: duplicate semantic keys: ${duplicateSemanticKeys.join(", ")}`);
requireCondition(codeFenceCount % 2 === 0,
  `SPEC.md: unbalanced fenced code blocks (${codeFenceCount} fences)`);
requireCondition(Boolean(specVersion), "SPEC.md: version table entry is missing");
requireCondition(specVersion === readmeVersion,
  `README.md/SPEC.md version mismatch: ${readmeVersion ?? "missing"} vs ${specVersion ?? "missing"}`);

checkMarkdown("SPEC.md", spec);
checkMarkdown("README.md", readme);

const familyCounts = Object.fromEntries(
  ["FR", "NFR", "SEC", "AC", "D"].map((family) => [
    family,
    definitions.filter((id) => id.startsWith(`${family}-`)).length,
  ]),
);

if (failures.length > 0) {
  for (const failure of failures) console.error(`ERROR: ${failure}`);
  process.exitCode = 1;
} else {
  console.log("Specification integrity checks passed.");
  console.log(JSON.stringify({ ...familyCounts, semanticKeys: semanticKeys.length, codeFenceCount }));
}
