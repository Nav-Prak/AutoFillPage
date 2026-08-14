import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import os from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { Browser, Builder, By, Key } from "selenium-webdriver";
import firefox from "selenium-webdriver/firefox.js";
import { createEvidence, resolveRunDirectory, writeEvidence } from "../lib/evidence.mjs";
import { startFixtureServers } from "../fixtures/server.mjs";
import { hashTree } from "../../scripts/lib/hash-tree.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const requestedBrowser = process.argv.includes("--browser")
  ? process.argv[process.argv.indexOf("--browser") + 1]
  : "all";
const allowDirty = process.argv.includes("--allow-dirty");
const browsers = requestedBrowser === "all" ? ["chrome", "firefox"] : [requestedBrowser];
if (browsers.some(browser => !["chrome", "firefox"].includes(browser))) throw new Error(`Unknown browser: ${requestedBrowser}`);

function git(...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function findExecutable(environmentName, candidates) {
  if (process.env[environmentName] && existsSync(process.env[environmentName])) return process.env[environmentName];
  const found = candidates.find(candidate => existsSync(candidate));
  if (!found) throw new Error(`${environmentName} is not set and no supported installed browser was found`);
  return found;
}

const chromeExecutable = () => findExecutable("AUTOFILLPAGE_CHROME_PATH", process.platform === "win32" ? [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
] : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]);

const firefoxExecutable = () => findExecutable("AUTOFILLPAGE_FIREFOX_PATH", process.platform === "win32" ? [
  "C:/Program Files/Mozilla Firefox/firefox.exe",
  "C:/Program Files (x86)/Mozilla Firefox/firefox.exe",
] : ["/usr/bin/firefox"]);

function check(id, passed, detail) {
  return { id, status: passed ? "passed" : "failed", detail };
}

function sendNativeShortcut(browserProcessId) {
  let command;
  let args;
  if (process.platform === "win32") {
    command = "powershell.exe";
    args = [
      "-NoProfile",
      "-NonInteractive",
      "-WindowStyle",
      "Hidden",
      "-File",
      resolve(root, "probes/gate-003/send-shortcut.ps1"),
      "-BrowserProcessId",
      String(browserProcessId),
    ];
  } else if (process.platform === "darwin") {
    command = "osascript";
    args = ["-e", "tell application \"System Events\" to keystroke \"y\" using {command down, shift down}"];
  } else {
    command = "xdotool";
    args = ["key", "ctrl+shift+y"];
  }
  const result = spawnSync(command, args, { encoding: "utf8", windowsHide: true });
  if (result.error || result.status !== 0) throw new Error(`Native shortcut failed: ${result.error?.message ?? result.stderr}`);
}

async function waitFor(getValue, predicate, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  let value;
  while (Date.now() < deadline) {
    value = await getValue();
    if (predicate(value)) return value;
    await new Promise(resolvePromise => setTimeout(resolvePromise, 100));
  }
  throw new Error(`Timed out waiting for browser state; last value: ${JSON.stringify(value)}`);
}

async function chromeProbe(artifactPath, origins) {
  const observations = [];
  const checks = [];
  const browser = await puppeteer.launch({
    executablePath: chromeExecutable(),
    pipe: true,
    headless: false,
    enableExtensions: [artifactPath],
    args: ["--enable-unsafe-extension-debugging", "--no-first-run", "--disable-default-apps"],
  });
  try {
    const extension = await waitFor(
      async () => [...(await browser.extensions()).values()].find(candidate => candidate.name === "AutoFillPage Architecture Probe") ?? null,
      value => Boolean(value),
    );
    const pages = await browser.pages();
    const pageA = pages[0] ?? await browser.newPage();
    const worker = await waitFor(
      async () => (await extension.workers())[0] ?? null,
      value => Boolean(value),
    );
    observations.push(`Background probe API: ${await worker.evaluate(() => typeof globalThis.AutoFillPageGate003)}`);
    await pageA.goto(`${origins.primary}/native-form?tab=A`);
    await pageA.bringToFront();
    await extension.triggerAction(pageA);
    const actionState = await waitFor(
      () => worker.evaluate(() => globalThis.AutoFillPageGate003.readState()),
      state => state?.invocationSource === "toolbar-action",
    );
    observations.push(`Toolbar action state: ${JSON.stringify(actionState)}`);
    if (actionState.lastOutcome !== "injected") throw new Error(`Toolbar action injection failed: ${actionState.error}`);
    const actionMarker = await waitFor(
      () => pageA.evaluate(() => JSON.parse(document.documentElement.dataset.autofillPageGate003 ?? "null")),
      marker => marker?.source === "toolbar-action",
    );
    checks.push(check("toolbar-action-injects-top-page", true, `CDP default action injected ${actionMarker.href}`));

    const pageB = await browser.newPage();
    await pageB.goto(`${origins.analytics}/native-form?tab=B`);
    await pageB.bringToFront();
    const blocked = await worker.evaluate(() => globalThis.AutoFillPageGate003.attemptNewScan());
    const markerBeforeFreshInvocation = await pageB.evaluate(() => JSON.parse(document.documentElement.dataset.autofillPageGate003 ?? "null"));
    checks.push(check(
      "workspace-new-scan-blocked-on-unrelated-tab",
      blocked?.ok === false && blocked?.state?.lastOutcome === "blocked-unbound-tab" && markerBeforeFreshInvocation === null,
      "Persistent-workspace scan policy rejected tab B and tab B had no injection marker",
    ));

    await extension.triggerAction(pageB);
    const reboundMarker = await waitFor(
      () => pageB.evaluate(() => JSON.parse(document.documentElement.dataset.autofillPageGate003 ?? "null")),
      marker => marker?.source === "toolbar-action",
    );
    checks.push(check("fresh-invocation-rebinds-unrelated-tab", true, `Fresh default action rebound ${reboundMarker.href}`));

    const pageC = await browser.newPage();
    await pageC.goto(`${origins.ats}/native-form?tab=shortcut`);
    await pageC.bringToFront();
    observations.push(`Registered commands: ${JSON.stringify(await worker.evaluate(() => chrome.commands.getAll()))}`);
    sendNativeShortcut(browser.process().pid);
    const shortcutMarker = await waitFor(
      () => pageC.evaluate(() => JSON.parse(document.documentElement.dataset.autofillPageGate003 ?? "null")),
      marker => marker?.source === "toolbar-action" && marker?.href.includes("tab=shortcut"),
    );
    checks.push(check("registered-shortcut-injects-top-page", true, `Reserved _execute_action shortcut injected ${shortcutMarker.href}`));
    observations.push(`Extension ID ${extension.id}`);
    return { version: await browser.version(), checks, observations };
  } catch (error) {
    observations.push(String(error?.stack ?? error));
    for (const id of [
      "toolbar-action-injects-top-page",
      "registered-shortcut-injects-top-page",
      "workspace-new-scan-blocked-on-unrelated-tab",
      "fresh-invocation-rebinds-unrelated-tab",
    ]) if (!checks.some(item => item.id === id)) checks.push({ id, status: "inconclusive", detail: String(error?.message ?? error) });
    return { version: await browser.version(), checks, observations };
  } finally {
    await browser.close();
  }
}

async function firefoxActionButton(driver, extensionId) {
  await driver.setContext(firefox.Context.CHROME);
  const unifiedButton = await driver.findElements(By.id("unified-extensions-button"));
  if (unifiedButton[0]) {
    try { await unifiedButton[0].click(); } catch { /* The action may already be pinned. */ }
  }
  await new Promise(resolvePromise => setTimeout(resolvePromise, 250));
  const action = await waitFor(() => driver.executeScript(`
    const extensionId = arguments[0];
    function walk(node, owned) {
      if (!node) return null;
      if (node.nodeType === Node.ELEMENT_NODE) {
        const element = node;
        const nextOwned = owned || element.getAttribute("data-extensionid") === extensionId || element.getAttribute("extension-id") === extensionId;
        if (nextOwned && element.matches("button, toolbarbutton, .unified-extensions-item-action-button")) return element;
        const shadowMatch = walk(element.shadowRoot, nextOwned);
        if (shadowMatch) return shadowMatch;
        owned = nextOwned;
      }
      for (const child of node.children || []) {
        const match = walk(child, owned);
        if (match) return match;
      }
      return null;
    }
    return walk(document.documentElement, false);
  `, extensionId), value => Boolean(value));
  await action.click();
  await driver.setContext(firefox.Context.CONTENT);
}

async function firefoxMarker(driver, source) {
  return waitFor(
    () => driver.executeScript("return JSON.parse(document.documentElement.dataset.autofillPageGate003 || 'null')"),
    marker => marker?.source === source,
  );
}

async function firefoxClickWorkspaceNewScan(driver, extensionId) {
  await driver.setContext(firefox.Context.CHROME);
  const sidebarPresent = await driver.executeScript(`
    const policy = WebExtensionPolicy.getByID(arguments[0]);
    return [...(policy?.extension?.views ?? [])].some(candidate => candidate.viewType === "sidebar");
  `, extensionId);
  if (!sidebarPresent) {
    await driver.executeScript(`
      const item = document.querySelector('[id^="sidebarswitcher_menu_"][id$="-sidebar-action"]');
      if (!item) throw new Error("Extension sidebar switcher entry was not found");
      return SidebarController.show(item.id.replace("sidebarswitcher_menu_", ""));
    `);
  }
  const view = await waitFor(
    () => driver.executeScript(`
      const policy = WebExtensionPolicy.getByID(arguments[0]);
      const sidebar = [...(policy?.extension?.views ?? [])].find(candidate => candidate.viewType === "sidebar");
      if (!sidebar) return null;
      const scope = Cu.waiveXrays(sidebar.contentWindow);
      const button = scope?.document?.querySelector("#new-scan");
      if (!button) return null;
      button.disabled = false;
      button.click();
      return { uri: sidebar.uri?.spec ?? null };
    `, extensionId),
    value => Boolean(value),
  );
  const blocked = await waitFor(
    () => driver.executeScript(`
      const policy = WebExtensionPolicy.getByID(arguments[0]);
      const sidebar = [...(policy?.extension?.views ?? [])].find(candidate => candidate.viewType === "sidebar");
      if (!sidebar) return null;
      return Cu.waiveXrays(sidebar.contentWindow)?.document?.querySelector("#status")?.textContent ?? null;
    `, extensionId),
    status => status === "blocked-unbound-tab",
  );
  return { ...view, blocked: blocked === "blocked-unbound-tab" };
}

async function firefoxProbe(artifactPath, origins) {
  const observations = [];
  const checks = [];
  const options = new firefox.Options()
    .setBinary(firefoxExecutable())
    .setPreference("browser.shell.checkDefaultBrowser", false)
    .setPreference("browser.startup.homepage_override.mstone", "ignore")
    .setPreference("extensions.unifiedExtensions.enabled", true);
  const service = new firefox.ServiceBuilder().addArguments("--allow-system-access");
  const driver = await new Builder()
    .forBrowser(Browser.FIREFOX)
    .setFirefoxOptions(options)
    .setFirefoxService(service)
    .build();
  let version = "unknown";
  try {
    const capabilities = await driver.getCapabilities();
    version = capabilities.get("browserVersion") ?? "unknown";
    const extensionId = await driver.installAddon(artifactPath, true);
    await driver.get(`${origins.primary}/native-form?tab=A`);
    const tabA = await driver.getWindowHandle();
    await driver.switchTo().newWindow("tab");
    const tabB = await driver.getWindowHandle();
    await driver.get(`${origins.analytics}/native-form?tab=B`);
    await driver.switchTo().window(tabA);
    await firefoxActionButton(driver, extensionId);
    const actionMarker = await firefoxMarker(driver, "toolbar-action");
    checks.push(check("toolbar-action-injects-top-page", true, `Toolbar action injected ${actionMarker.href}`));
    await driver.switchTo().window(tabB);
    const markerBeforeFreshInvocation = await driver.executeScript("return JSON.parse(document.documentElement.dataset.autofillPageGate003 || 'null')");
    try {
      const workspaceAttempt = await firefoxClickWorkspaceNewScan(driver, extensionId);
      observations.push(`Firefox live sidebar: ${workspaceAttempt?.uri ?? "not found"}`);
      await driver.setContext(firefox.Context.CONTENT);
      const markerAfterAttempt = await driver.executeScript("return JSON.parse(document.documentElement.dataset.autofillPageGate003 || 'null')");
      checks.push(check(
        "workspace-new-scan-blocked-on-unrelated-tab",
        markerBeforeFreshInvocation === null && markerAfterAttempt === null && workspaceAttempt?.blocked === true,
        workspaceAttempt ? "Live sidebar New scan reached the policy guard and was rejected" : "Firefox live sidebar view was not discoverable",
      ));
    } catch (error) {
      observations.push(`Firefox live-sidebar automation: ${String(error?.message ?? error)}`);
      checks.push({
        id: "workspace-new-scan-blocked-on-unrelated-tab",
        status: "inconclusive",
        detail: `Live sidebar automation did not complete: ${String(error?.message ?? error)}`,
      });
      await driver.setContext(firefox.Context.CONTENT);
    }

    await firefoxActionButton(driver, extensionId);
    const reboundMarker = await firefoxMarker(driver, "toolbar-action");
    checks.push(check("fresh-invocation-rebinds-unrelated-tab", true, `Fresh toolbar action rebound ${reboundMarker.href}`));

    await driver.switchTo().newWindow("tab");
    await driver.get(`${origins.ats}/native-form?tab=shortcut`);
    await driver.setContext(firefox.Context.CHROME);
    await driver.actions()
      .keyDown(Key.CONTROL).keyDown(Key.SHIFT).sendKeys("y")
      .keyUp(Key.SHIFT).keyUp(Key.CONTROL).perform();
    await driver.setContext(firefox.Context.CONTENT);
    const shortcutMarker = await firefoxMarker(driver, "toolbar-action");
    checks.push(check("registered-shortcut-injects-top-page", true, `Reserved _execute_action shortcut injected ${shortcutMarker.href}`));
    observations.push(`Temporary add-on ID ${extensionId}`);
    return { version, checks, observations };
  } catch (error) {
    observations.push(String(error?.stack ?? error));
    for (const id of [
      "toolbar-action-injects-top-page",
      "registered-shortcut-injects-top-page",
      "workspace-new-scan-blocked-on-unrelated-tab",
      "fresh-invocation-rebinds-unrelated-tab",
    ]) if (!checks.some(item => item.id === id)) checks.push({ id, status: "inconclusive", detail: String(error?.message ?? error) });
    return { version, checks, observations };
  } finally {
    await driver.quit();
  }
}

const dirty = git("status", "--porcelain").length > 0;
if (dirty && !allowDirty) throw new Error("Refusing qualifying evidence from a dirty worktree; commit first or use --allow-dirty for diagnostics");
const build = spawnSync(process.execPath, [resolve(root, "scripts/build-extension.mjs")], { cwd: root, stdio: "inherit" });
if (build.error || build.status !== 0) throw new Error(`Extension build failed: ${build.error?.message ?? `exit ${build.status}`}`);
const commit = git("rev-parse", "HEAD");
const runDirectory = resolveRunDirectory(resolve(root, "probe-results"), { commit });
await mkdir(runDirectory, { recursive: true });
const servers = await startFixtureServers();
let failed = false;
try {
  for (const browserName of browsers) {
    const startedAt = new Date();
    const artifactPath = resolve(root, "dist", browserName);
    const artifactDigest = await hashTree(artifactPath);
    const result = browserName === "chrome"
      ? await chromeProbe(artifactPath, { primary: servers.primaryOrigin, ats: servers.atsOrigin, analytics: servers.analyticsOrigin })
      : await firefoxProbe(artifactPath, { primary: servers.primaryOrigin, ats: servers.atsOrigin, analytics: servers.analyticsOrigin });
    const statuses = result.checks.map(item => item.status);
    const overall = statuses.includes("failed") ? "failed" : statuses.every(status => status === "passed") ? "passed" : "inconclusive";
    const evidence = createEvidence({
      gateId: "GATE-003",
      result: overall,
      commit,
      sourceDirty: dirty,
      browser: { name: browserName, version: result.version },
      os: `${os.platform()} ${os.release()} ${os.arch()}`,
      extensionArtifactSha256: artifactDigest,
      fixtureIds: ["native-form"],
      checks: result.checks,
      startedAt,
      finishedAt: new Date(),
      observations: result.observations,
      artifacts: [],
    });
    const path = await writeEvidence(runDirectory, evidence);
    console.log(`${browserName}: ${overall} (${path})`);
    if (overall !== "passed") failed = true;
  }
} finally {
  await servers.close();
}
console.log(`Evidence run directory: ${runDirectory}`);
if (failed) process.exitCode = 1;
