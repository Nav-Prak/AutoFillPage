import { readFile, readdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const expectedFiles = ["background.js", "compat.js", "manifest.json", "workspace.css", "workspace.html", "workspace.js"];
const requiredCommon = ["activeTab", "scripting", "storage"];
const failures = [];

function sameMembers(actual, expected) {
  return JSON.stringify([...actual].sort()) === JSON.stringify([...expected].sort());
}

for (const browser of ["firefox", "chrome"]) {
  const directory = resolve(root, "dist", browser);
  const files = (await readdir(directory)).sort();
  const manifest = JSON.parse(await readFile(resolve(directory, "manifest.json"), "utf8"));
  const expectedPermissions = browser === "chrome" ? [...requiredCommon, "sidePanel"] : requiredCommon;
  if (!sameMembers(files, expectedFiles)) failures.push(`${browser}: unexpected package files: ${files.join(", ")}`);
  if (!sameMembers(manifest.permissions, expectedPermissions)) failures.push(`${browser}: required permissions drifted`);
  if (!sameMembers(manifest.optional_permissions, ["webNavigation"])) failures.push(`${browser}: optional API permissions drifted`);
  if (manifest.optional_host_permissions?.includes("<all_urls>")) failures.push(`${browser}: <all_urls> is forbidden`);
  if (manifest.background?.service_worker !== (browser === "chrome" ? "background.js" : undefined)) failures.push(`${browser}: wrong service-worker declaration`);
  if (browser === "firefox" && !sameMembers(manifest.background?.scripts ?? [], ["compat.js", "background.js"])) failures.push("firefox: wrong background scripts");
  if (browser === "chrome" && manifest.side_panel?.default_path !== "workspace.html") failures.push("chrome: side panel missing");
  if (browser === "firefox" && manifest.sidebar_action?.default_panel !== "workspace.html") failures.push("firefox: sidebar missing");
  const packagedText = await Promise.all(files.filter(file => file.endsWith(".js") || file.endsWith(".html")).map(file => readFile(resolve(directory, file), "utf8")));
  if (packagedText.some(text => /https?:\/\//.test(text))) failures.push(`${browser}: remote executable reference found`);
}

if (failures.length) {
  failures.forEach(failure => console.error(`ERROR: ${failure}`));
  process.exitCode = 1;
} else {
  console.log("Dual-manifest package validation passed.");
}
