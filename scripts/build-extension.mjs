import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(root, "extension/src");
const output = resolve(root, "dist");
if (dirname(output) !== root || output === root) throw new Error("Refusing unsafe build output path");

const base = JSON.parse(await readFile(resolve(root, "extension/manifest.base.json"), "utf8"));
const variants = {
  chrome: {
    ...base,
    permissions: [...base.permissions, "sidePanel"],
    background: { service_worker: "background.js" },
    side_panel: { default_path: "workspace.html" },
  },
  firefox: {
    ...base,
    background: { scripts: ["compat.js", "background.js"] },
    sidebar_action: { default_title: "AutoFillPage", default_panel: "workspace.html" },
    browser_specific_settings: {
      gecko: {
        id: "autofillpage-probe@nav-prak",
        strict_min_version: "144.0",
        data_collection_permissions: {
          required: ["personallyIdentifyingInfo", "websiteContent"],
          optional: ["authenticationInfo"]
        }
      }
    }
  }
};

await rm(output, { recursive: true, force: true });
for (const [browser, manifest] of Object.entries(variants)) {
  const target = resolve(output, browser);
  await mkdir(target, { recursive: true });
  await cp(source, target, { recursive: true });
  await writeFile(resolve(target, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
}
console.log(`Built ${Object.keys(variants).join(" and ")} extension artifacts.`);
