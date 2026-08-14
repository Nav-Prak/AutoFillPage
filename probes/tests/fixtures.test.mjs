import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { startFixtureServers } from "../fixtures/server.mjs";

const catalog = JSON.parse(await readFile(new URL("../fixtures/catalog.json", import.meta.url), "utf8"));

test("fixture catalog routes are reachable on isolated origins", async t => {
  const servers = await startFixtureServers();
  t.after(() => servers.close());
  assert.notEqual(servers.primaryOrigin, servers.secondaryOrigin);

  for (const fixture of catalog.fixtures) {
    const origin = fixture.origin === "primary" ? servers.primaryOrigin : servers.secondaryOrigin;
    const suffix = fixture.id === "slow-endpoint" ? "?delayMs=1" : "";
    const response = await fetch(`${origin}${fixture.path}${suffix}`, { redirect: "manual" });
    const expected = fixture.id.includes("redirect") && fixture.id !== "redirect-target" ? 302 : 200;
    assert.equal(response.status, expected, fixture.id);
  }
});

test("mixed-frame fixture names both target origins", async t => {
  const servers = await startFixtureServers();
  t.after(() => servers.close());
  const response = await fetch(`${servers.primaryOrigin}/mixed-frame-host`);
  const body = await response.text();
  assert.match(body, /src="\/same-origin-frame"/);
  assert.ok(body.includes(`${servers.secondaryOrigin}/ats-frame`));
  assert.ok(body.includes(`${servers.secondaryOrigin}/analytics-frame`));
});

test("fixture pages set a restrictive CSP", async t => {
  const servers = await startFixtureServers();
  t.after(() => servers.close());
  const response = await fetch(`${servers.primaryOrigin}/native-form`);
  const policy = response.headers.get("content-security-policy");
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /frame-src http:\/\/127\.0\.0\.1:\*/);
});
