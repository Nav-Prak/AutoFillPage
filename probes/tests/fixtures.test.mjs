import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createBoundedCandidateLabels, startFixtureServers } from "../fixtures/server.mjs";

const catalog = JSON.parse(await readFile(new URL("../fixtures/catalog.json", import.meta.url), "utf8"));

test("fixture catalog routes are reachable on isolated origins", async t => {
  const servers = await startFixtureServers();
  t.after(() => servers.close());
  const origins = {
    primary: servers.primaryOrigin,
    ats: servers.atsOrigin,
    analytics: servers.analyticsOrigin,
  };
  assert.equal(new Set(Object.values(origins).map(origin => new URL(origin).hostname)).size, 3);

  for (const fixture of catalog.fixtures) {
    const origin = origins[fixture.origin];
    const suffix = fixture.id === "slow-endpoint" ? "?delayMs=1" : "";
    const response = await fetch(`${origin}${fixture.path}${suffix}`, { redirect: "manual" });
    const expected = fixture.id.includes("redirect") && fixture.id !== "redirect-target" ? 307 : 200;
    assert.equal(response.status, expected, fixture.id);
  }
});

test("mixed-frame fixture separates permission-granted ATS and ungranted analytics hosts", async t => {
  const servers = await startFixtureServers();
  t.after(() => servers.close());
  const response = await fetch(`${servers.primaryOrigin}/mixed-frame-host`);
  const body = await response.text();
  assert.match(body, /src="\/same-origin-frame"/);
  assert.ok(body.includes(`${servers.atsOrigin}/ats-frame`));
  assert.ok(body.includes(`${servers.analyticsOrigin}/analytics-frame`));
  assert.notEqual(new URL(servers.atsOrigin).hostname, new URL(servers.analyticsOrigin).hostname);
});

test("fixture pages set a restrictive CSP", async t => {
  const servers = await startFixtureServers();
  t.after(() => servers.close());
  const response = await fetch(`${servers.primaryOrigin}/native-form`);
  const policy = response.headers.get("content-security-policy");
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /frame-src http:\/\/127\.0\.0\.1:\*/);
  assert.match(policy, /http:\/\/localhost:\*/);
  assert.match(policy, /http:\/\/127\.0\.0\.2:\*/);
});

test("AC-044 fixtures independently mutate to DOB and ambiguous semantics", async t => {
  const servers = await startFixtureServers();
  t.after(() => servers.close());
  const dob = await (await fetch(`${servers.primaryOrigin}/dynamic-sensitive/dob`)).text();
  const ambiguous = await (await fetch(`${servers.primaryOrigin}/dynamic-sensitive/ambiguous`)).text();
  assert.match(dob, /Date of birth/);
  assert.match(dob, /dateOfBirth/);
  assert.match(ambiguous, /Additional information/);
  assert.match(ambiguous, /input\.name = "answer"/);
});

test("AC-047 fixture has fifty 500-scalar labels and one markup-bearing 501-scalar label", () => {
  const labels = createBoundedCandidateLabels();
  assert.equal(labels.length, 51);
  for (const label of labels.slice(0, 50)) assert.equal([...label].length, 500);
  assert.equal([...labels[50]].length, 501);
  assert.match(labels[50], /<img src=x onerror=alert\(1\)>/);
});

test("AC-026 exposes distinct autosave, change-navigation, and lookup-navigation mechanisms", async t => {
  const servers = await startFixtureServers();
  t.after(() => servers.close());
  const autosave = await (await fetch(`${servers.primaryOrigin}/page-side-effects/autosave`)).text();
  const changeNavigation = await (await fetch(`${servers.primaryOrigin}/page-side-effects/change-navigation`)).text();
  const lookupNavigation = await (await fetch(`${servers.primaryOrigin}/lookup-widget/input-navigation`)).text();
  assert.match(autosave, /dataset\.autosaved/);
  assert.match(changeNavigation, /source=field-change/);
  assert.match(lookupNavigation, /source=lookup-input/);
});

test("request observation proves redirect targets were not reached without retaining secrets", async t => {
  const servers = await startFixtureServers();
  t.after(() => servers.close());
  await fetch(`${servers.primaryOrigin}/__probe/reset`, { method: "POST" });
  const canonicalBody = JSON.stringify({ field: "value" });
  const redirect = await fetch(`${servers.primaryOrigin}/redirect/cross?token=not-logged`, {
    method: "POST",
    headers: {
      authorization: "Bearer never-record-this",
      "x-probe-secret": "never-record-this-either",
      "content-type": "application/json",
    },
    body: canonicalBody,
    redirect: "manual",
  });
  assert.equal(redirect.status, 307);

  const logResponse = await fetch(`${servers.atsOrigin}/__probe/requests`);
  const requests = await logResponse.json();
  assert.equal(requests.filter(entry => entry.pathname === "/redirect/cross").length, 1);
  assert.equal(requests.filter(entry => entry.pathname === "/redirect-target").length, 0);
  assert.deepEqual(requests[0], {
    originRole: "primary",
    method: "POST",
    pathname: "/redirect/cross",
    receivedAuthorization: true,
    receivedCustomSecretHeader: true,
    bodyByteLength: Buffer.byteLength(canonicalBody),
    bodySha256: createHash("sha256").update(canonicalBody).digest("hex"),
    timestamp: requests[0].timestamp,
  });
  assert.doesNotMatch(JSON.stringify(requests), /never-record-this|not-logged|"field":"value"/);
});
