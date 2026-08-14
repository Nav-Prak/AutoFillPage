import { createServer } from "node:http";

const htmlHeaders = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; frame-src http://127.0.0.1:*; style-src 'unsafe-inline'",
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

function dynamicSensitiveFixture() {
  return html("dynamic-sensitive", `<label id="mutable-label">Preferred name <input id="mutable" name="preferredName"></label>
    <button id="mutate" type="button">Mutate field</button>`,
    `document.querySelector("#mutate").addEventListener("click", () => {
      document.querySelector("#mutable-label").firstChild.textContent = "Date of birth ";
      const input = document.querySelector("#mutable"); input.name = "dateOfBirth"; input.type = "date";
    });`);
}

function lookupFixture() {
  return html("lookup-widget", `<label>Skill search <input id="query" role="combobox" aria-controls="results"></label><div id="results" role="listbox"></div>`,
    `let generation = 0;
    document.querySelector("#query").addEventListener("input", event => {
      generation += 1;
      document.querySelector("#results").innerHTML = ["Engineer", "Engineering Manager"]
        .map((label, index) => '<div role="option" data-generation="' + generation + '" data-candidate-id="' + generation + '-' + index + '">' + label + '</div>').join("");
    });`);
}

function dependentFieldsFixture() {
  return html("dependent-fields", `<label>Country <select id="country"><option value="">Choose</option><option value="US">United States</option></select></label><div id="dependent"></div>`,
    `document.querySelector("#country").addEventListener("change", () => {
      document.querySelector("#dependent").innerHTML = '<label>State <select id="state"><option>California</option></select></label>';
    });`);
}

function sideEffectsFixture() {
  return html("page-side-effects", `<label>Answer <input id="answer"></label><output id="events"></output>`,
    `document.querySelector("#answer").addEventListener("change", () => {
      document.body.dataset.autosaved = "true";
      document.querySelector("#events").textContent = "page-owned autosave";
    });`);
}

function createHandler(role, peerOrigin) {
  return (request, response) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
    if (url.pathname === "/health") {
      send(response, 200, { "content-type": "application/json" }, JSON.stringify({ ok: true, role }));
      return;
    }
    if (url.pathname === "/native-form") return send(response, 200, htmlHeaders, formFixture());
    if (url.pathname === "/aria-widgets") return send(response, 200, htmlHeaders, ariaFixture());
    if (url.pathname === "/repeated-sections") return send(response, 200, htmlHeaders, repeatedSectionsFixture());
    if (url.pathname === "/dynamic-sensitive") return send(response, 200, htmlHeaders, dynamicSensitiveFixture());
    if (url.pathname === "/lookup-widget") return send(response, 200, htmlHeaders, lookupFixture());
    if (url.pathname === "/dependent-fields") return send(response, 200, htmlHeaders, dependentFieldsFixture());
    if (url.pathname === "/page-side-effects") return send(response, 200, htmlHeaders, sideEffectsFixture());
    if (url.pathname === "/same-origin-frame") return send(response, 200, htmlHeaders, formFixture());
    if (url.pathname === "/ats-frame") return send(response, 200, htmlHeaders, formFixture());
    if (url.pathname === "/analytics-frame") return send(response, 200, htmlHeaders, html("analytics-frame", "<p>Unrelated frame</p>"));
    if (url.pathname === "/mixed-frame-host") {
      const page = html("mixed-frame-host", `<iframe id="same" src="/same-origin-frame"></iframe><iframe id="ats" src="${peerOrigin}/ats-frame"></iframe><iframe id="analytics" src="${peerOrigin}/analytics-frame"></iframe>`);
      return send(response, 200, htmlHeaders, page);
    }
    if (url.pathname === "/csp-endpoint") {
      return send(response, 200, { "content-type": "application/json", "access-control-allow-origin": "*" }, JSON.stringify({ ok: true }));
    }
    if (url.pathname === "/redirect/same") return send(response, 302, { location: "/redirect-target" });
    if (url.pathname === "/redirect/cross") return send(response, 302, { location: `${peerOrigin}/redirect-target` });
    if (url.pathname === "/redirect-target") return send(response, 200, { "content-type": "application/json" }, JSON.stringify({ replayed: true }));
    if (url.pathname === "/slow") {
      const delayMs = Math.min(Math.max(Number(url.searchParams.get("delayMs") ?? 61_000), 0), 120_000);
      setTimeout(() => send(response, 200, { "content-type": "application/json" }, JSON.stringify({ delayMs })), delayMs);
      return;
    }
    send(response, 404, { "content-type": "text/plain; charset=utf-8" }, "Not found");
  };
}

function listen(server, host) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, host, () => {
      server.off("error", reject);
      const address = server.address();
      resolve(`http://${host}:${address.port}`);
    });
  });
}

function close(server) {
  return new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

export async function startFixtureServers({ host = "127.0.0.1" } = {}) {
  let primaryOrigin;
  let secondaryOrigin;
  const primary = createServer((request, response) => createHandler("primary", secondaryOrigin)(request, response));
  const secondary = createServer((request, response) => createHandler("secondary", primaryOrigin)(request, response));
  try {
    primaryOrigin = await listen(primary, host);
    secondaryOrigin = await listen(secondary, host);
  } catch (error) {
    if (primary.listening) await close(primary);
    if (secondary.listening) await close(secondary);
    throw error;
  }
  return {
    primaryOrigin,
    secondaryOrigin,
    close: () => Promise.all([close(primary), close(secondary)]),
  };
}
