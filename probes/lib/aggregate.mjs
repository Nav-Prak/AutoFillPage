const checkStatuses = new Set(["passed", "failed", "inconclusive"]);

export function evidenceErrors(gate, record) {
  const errors = [];
  const label = `${record?.gateId ?? "unknown"}/${record?.browser?.name ?? "unknown"}`;
  if (record?.schemaVersion !== 1) errors.push(`${label}: unsupported schemaVersion`);
  if (record?.gateId !== gate.id) errors.push(`${label}: gate ID does not match ${gate.id}`);
  if (!gate.browsers.includes(record?.browser?.name)) errors.push(`${label}: browser is not required by the gate`);
  if (!record?.browser?.version) errors.push(`${label}: browser version is required`);
  if (!/^[0-9a-f]{40}$/i.test(record?.commit ?? "")) errors.push(`${label}: full commit SHA is required`);
  if (record?.sourceDirty === true) errors.push(`${label}: dirty-worktree evidence is diagnostic only`);
  if (!/^[0-9a-f]{64}$/i.test(record?.extensionArtifactSha256 ?? "")) errors.push(`${label}: artifact SHA-256 is required`);
  if (!Number.isFinite(Date.parse(record?.finishedAt))) errors.push(`${label}: finishedAt is invalid`);
  const fixtureIds = new Set(record?.fixtureIds ?? []);
  for (const fixture of gate.fixtures) if (!fixtureIds.has(fixture)) errors.push(`${label}: missing fixture ${fixture}`);

  const checks = new Map();
  for (const check of record?.checks ?? []) {
    if (checks.has(check.id)) errors.push(`${label}: duplicate check ${check.id}`);
    checks.set(check.id, check.status);
    if (!checkStatuses.has(check.status)) errors.push(`${label}: invalid check status for ${check.id}`);
  }
  for (const id of gate.requiredChecks ?? []) if (!checks.has(id)) errors.push(`${label}: missing check ${id}`);
  const requiredStatuses = (gate.requiredChecks ?? []).map(id => checks.get(id));
  const derivedResult = requiredStatuses.includes("failed")
    ? "failed"
    : requiredStatuses.length > 0 && requiredStatuses.every(status => status === "passed")
      ? "passed"
      : "inconclusive";
  if (record?.result !== derivedResult) errors.push(`${label}: result ${record?.result} does not match checks (${derivedResult})`);
  return errors;
}

export function deriveGateStatus(gate, records, { probeImplemented = Boolean(gate.probe) } = {}) {
  if (!probeImplemented) return "planned";
  const valid = records.filter(record => evidenceErrors(gate, record).length === 0);
  const latest = new Map();
  for (const record of valid) {
    const browser = record.browser.name;
    const existing = latest.get(browser);
    if (!existing || Date.parse(record.finishedAt) > Date.parse(existing.finishedAt)) latest.set(browser, record);
  }
  if ([...latest.values()].some(record => record.result === "failed")) return "failed";
  if (gate.browsers.every(browser => latest.get(browser)?.result === "passed")) return "passed";
  return "implemented";
}
