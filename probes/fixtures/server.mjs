import { createHash } from "node:crypto";
import { createServer } from "node:http";

const htmlHeaders = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; frame-src http://127.0.0.1:* http://localhost:* http://127.0.0.2:*; style-src 'unsafe-inline'",
};

function html(title, body, script = "") {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title></head>
<body data-fixture-title="${title}">${body}${script ? `<script>${script}</script>` : ""}</body>
</html>`;
}

function send(response, status, headers, body = "") {
  response.writeHead(status, { "cache-control": "no-store", ...headers });
  response.end(body);
}

function formFixture() {
  return html("native-form", `
    <form id="application">
      <label>First name <input name="firstName" autocomplete="given-name"></label>
      <label>Email <input name="email" type="email" autocomplete="email"></label>
      <label>Summary <textarea name="summary" maxlength="500"></textarea></label>
      <fieldset><legend>Work authorization</legend>
        <label><input type="radio" name="authorized" value="yes"> Yes</label>
        <label><input type="radio" name="authorized" value="no"> No</label>
      </fieldset>
      <button type="submit">Submit application</button>
    </form>`,
    `document.querySelector("form").addEventListener("submit", event => {
      event.preventDefault(); document.body.dataset.submitted = "true";
    });`);
}

function ariaFixture() {
  return html("aria-widgets", `
    <label id="skills-label">Skills</label>
    <div role="combobox" aria-labelledby="skills-label" aria-controls="skills-list" aria-expanded="true" tabindex="0"></div>
    <div id="skills-list" role="listbox" aria-multiselectable="true">
      <div role="option" data-candidate-id="typescript">TypeScript</div>
      <div role="option" data-candidate-id="security">Security</div>
    </div>
    <div role="switch" aria-checked="false" aria-label="Open to relocation" tabindex="0"></div>`);
}

function repeatedSectionsFixture() {
  return html("repeated-sections", `
    <section aria-labelledby="job-one"><h2 id="job-one">Employment 1</h2><label>Company <input name="job[0].company"></label></section>
    <section aria-labelledby="job-two"><h2 id="job-two">Employment 2</h2><label>Company <input name="job[1].company"></label></section>
    <section aria-labelledby="school-one"><h2 id="school-one">Education 1</h2><label>School <input name="school[0].name"></label></section>
    <section aria-labelledby="school-two"><h2 id="school-two">Education 2</h2><label>School <input name="school[1].name"></label></section>`);
}

function dynamicSensitiveFixture(mode) {
  const mutation = mode === "dob"
    ? `label.firstChild.textContent = "Date of birth "; input.name = "dateOfBirth"; input.type = "date";`
    : `label.firstChild.textContent = "Additional information "; input.name = "answer"; input.removeAttribute("autocomplete");`;
  return html(`dynamic-sensitive-${mode}`, `<label id="mutable-label">Preferred name <input id="mutable" name="preferredName" autocomplete="nickname"></label>
    <button id="mutate" type="button">Mutate field</button>`,
    `document.querySelector("#mutate").addEventListener("click", () => {
      const label = document.querySelector("#mutable-label"); const input = document.querySelector("#mutable"); ${mutation}
      document.body.dataset.mutation = "${mode}";
    });`);
}

function lookupFixture() {
  return html("lookup-widget", `<label>Skill search <input id="query" role="combobox" aria-controls="results"></label><div id="results" role="listbox"></div>`,
    `let generation = 0;
    document.querySelector("#query").addEventListener("input", () => {
      generation += 1;
      const results = document.querySelector("#results"); results.replaceChildren();
      for (const [index, label] of ["Engineer", "Engineering Manager"].entries()) {
        const option = document.createElement("div"); option.role = "option"; option.textContent = label;
        option.dataset.generation = String(generation); option.dataset.candidateId = generation + "-" + index; results.append(option);
      }
    });`);
}

export function createBoundedCandidateLabels() {
  const labels = Array.from({ length: 50 }, (_, index) => String.fromCodePoint(65 + (index % 26)).repeat(500));
  const markup = "<img src=x onerror=alert(1)>";
  labels.push(markup + "X".repeat(501 - Array.from(markup).length));
  return labels;
}

function boundedLookupFixture() {
  const labels = JSON.stringify(createBoundedCandidateLabels());
  return html("lookup-bounded-labels", `<label>Candidate search <input id="query" role="combobox" aria-controls="results"></label><div id="results" role="listbox"></div>`,
    `document.querySelector("#query").addEventListener("input", () => {
      const labels = ${labels};
      const results = document.querySelector("#results"); results.replaceChildren();
      for (const [index, label] of labels.entries()) {
        const option = document.createElement("div"); option.role = "option"; option.textContent = label;
        option.dataset.candidateId = "bounded-" + index; results.append(option);
      }
      document.body.dataset.candidateCount = String(labels.length);
    });`);
}

function lookupNavigationFixture() {
  return html("lookup-input-navigation", `<label>Lookup <input id="query" role="combobox"></label>`,
    `document.querySelector("#query").addEventListener("input", () => {
      window.location.assign("/page-side-effects/navigation-target?source=lookup-input");
    });`);
}

function dependentFieldsFixture() {
  return html("dependent-fields", `<label>Country <select id="country"><option value="">Choose</option><option value="US">United States</option></select></label><div id="dependent"></div>`,
    `document.querySelector("#country").addEventListener("change", () => {
      document.querySelector("#dependent").innerHTML = '<label>State <select id="state"><option>California</option></select></label>';
    });`);
}

function autosaveFixture() {
  return html("page-autosave", `<label>Answer <input id="answer"></label><output id="events"></output>`,
    `document.querySelector("#answer").addEventListener("change", () => {
      document.body.dataset.autosaved = "true"; document.querySelector("#events").textContent = "page-owned autosave";
    });`);
}

function changeNavigationFixture() {
  return html("page-change-navigation", `<label>Answer <input id="answer"></label>`,
    `document.querySelector("#answer").addEventListener("change", () => {
      window.location.assign("/page-side-effects/navigation-target?source=field-change");
    });`);
}

function createRecorder(limit = 500) {
  let entries = [];
  return {
    add(entry) {
      entries.push(Object.freeze(entry));
      if (entries.length > limit) entries = entries.slice(-limit);
    },
    reset() { entries = []; },
    snapshot() { return entries.map(entry => ({ ...entry })); },
  };
}

async function bodyFingerprint(request) {
  const hash = createHash("sha256");
  let bodyByteLength = 0;
  for await (const chunk of request) {
    bodyByteLength += chunk.length;
    hash.update(chunk);
  }
  return { bodyByteLength, bodySha256: bodyByteLength === 0 ? null : hash.digest("hex") };
}

async function handleRequest(role, origins, recorder, request, response) {
  const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
  if (url.pathname === "/__probe/requests" && request.method === "GET") {
    return send(response, 200, { "content-type": "application/json", "access-control-allow-origin": "*" }, JSON.stringify(recorder.snapshot()));
  }
  if (url.pathname === "/__probe/reset" && request.method === "POST") {
    recorder.reset();
    return send(response, 204, { "access-control-allow-origin": "*" });
  }
  if (url.pathname.startsWith("/__probe/")) return send(response, 405, { allow: "GET, POST" });

  const fingerprint = await bodyFingerprint(request);
  recorder.add({
    originRole: role,
    method: request.method ?? "GET",
    pathname: url.pathname.slice(0, 2048),
    receivedAuthorization: request.headers.authorization !== undefined,
    receivedCustomSecretHeader: request.headers["x-probe-secret"] !== undefined,
    ...fingerprint,
    timestamp: new Date().toISOString(),
  });

  if (url.pathname === "/health") return send(response, 200, { "content-type": "application/json" }, JSON.stringify({ ok: true, role }));
  if (url.pathname === "/native-form") return send(response, 200, htmlHeaders, formFixture());
  if (url.pathname === "/aria-widgets") return send(response, 200, htmlHeaders, ariaFixture());
  if (url.pathname === "/repeated-sections") return send(response, 200, htmlHeaders, repeatedSectionsFixture());
  if (url.pathname === "/dynamic-sensitive/dob") return send(response, 200, htmlHeaders, dynamicSensitiveFixture("dob"));
  if (url.pathname === "/dynamic-sensitive/ambiguous") return send(response, 200, htmlHeaders, dynamicSensitiveFixture("ambiguous"));
  if (url.pathname === "/lookup-widget") return send(response, 200, htmlHeaders, lookupFixture());
  if (url.pathname === "/lookup-widget/bounded-labels") return send(response, 200, htmlHeaders, boundedLookupFixture());
  if (url.pathname === "/lookup-widget/input-navigation") return send(response, 200, htmlHeaders, lookupNavigationFixture());
  if (url.pathname === "/dependent-fields") return send(response, 200, htmlHeaders, dependentFieldsFixture());
  if (url.pathname === "/page-side-effects/autosave") return send(response, 200, htmlHeaders, autosaveFixture());
  if (url.pathname === "/page-side-effects/change-navigation") return send(response, 200, htmlHeaders, changeNavigationFixture());
  if (url.pathname === "/page-side-effects/navigation-target") return send(response, 200, htmlHeaders, html("navigation-target", "<p>Page-owned navigation completed</p>"));
  if (url.pathname === "/same-origin-frame" || url.pathname === "/ats-frame") return send(response, 200, htmlHeaders, formFixture());
  if (url.pathname === "/analytics-frame") return send(response, 200, htmlHeaders, html("analytics-frame", "<p>Unrelated frame</p>"));
  if (url.pathname === "/mixed-frame-host") {
    const page = html("mixed-frame-host", `<iframe id="same" src="/same-origin-frame"></iframe><iframe id="ats" src="${origins.ats}/ats-frame"></iframe><iframe id="analytics" src="${origins.analytics}/analytics-frame"></iframe>`);
    return send(response, 200, htmlHeaders, page);
  }
  if (url.pathname === "/csp-endpoint") {
    return send(response, 200, { "content-type": "application/json", "access-control-allow-origin": "*" }, JSON.stringify({ ok: true }));
  }
  if (url.pathname === "/redirect/same") return send(response, 307, { location: "/redirect-target" });
  if (url.pathname === "/redirect/cross") return send(response, 307, { location: `${origins.ats}/redirect-target` });
  if (url.pathname === "/redirect-target") return send(response, 200, { "content-type": "application/json" }, JSON.stringify({ replayed: true }));
  if (url.pathname === "/slow") {
    const delayMs = Math.min(Math.max(Number(url.searchParams.get("delayMs") ?? 61_000), 0), 120_000);
    setTimeout(() => send(response, 200, { "content-type": "application/json" }, JSON.stringify({ delayMs })), delayMs);
    return;
  }
  send(response, 404, { "content-type": "text/plain; charset=utf-8" }, "Not found");
}

function fixtureServer(role, origins, recorder) {
  return createServer((request, response) => {
    handleRequest(role, origins, recorder, request, response).catch(error => {
      if (!response.headersSent) send(response, 500, { "content-type": "text/plain; charset=utf-8" }, "Fixture server error");
      else response.destroy(error);
    });
  });
}

function listen(server, bindHost, publicHost = bindHost) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, bindHost, () => {
      server.off("error", reject);
      resolve(`http://${publicHost}:${server.address().port}`);
    });
  });
}

function close(server) {
  return new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

export async function startFixtureServers({
  primaryHost = "127.0.0.1",
  atsHost = "localhost",
  analyticsHost = "127.0.0.2",
} = {}) {
  const origins = {};
  const recorder = createRecorder();
  const servers = {
    primary: fixtureServer("primary", origins, recorder),
    ats: fixtureServer("ats", origins, recorder),
    analytics: fixtureServer("analytics", origins, recorder),
  };
  try {
    origins.primary = await listen(servers.primary, primaryHost);
    origins.ats = await listen(servers.ats, atsHost, atsHost);
    origins.analytics = await listen(servers.analytics, analyticsHost);
  } catch (error) {
    await Promise.all(Object.values(servers).filter(server => server.listening).map(close));
    throw error;
  }
  return {
    primaryOrigin: origins.primary,
    atsOrigin: origins.ats,
    analyticsOrigin: origins.analytics,
    getRequests: () => recorder.snapshot(),
    resetRequests: () => recorder.reset(),
    close: () => Promise.all(Object.values(servers).map(close)),
  };
}
