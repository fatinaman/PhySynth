const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const target = join(
  process.cwd(),
  "node_modules",
  "app-builder-lib",
  "out",
  "targets",
  "nsis",
  "NsisTarget.js",
);
const original = `        else {
            const wineVm = new WineVm_1.WineVmManager((_a = packager.config.toolsets) === null || _a === void 0 ? void 0 : _a.wine);
            await wineVm.exec(installerPath, [], { env: { __COMPAT_LAYER: "RunAsInvoker" } });
        }`;
const replacement = `        else {
            await nsisUtil_1.UninstallerReader.exec(installerPath, uninstallerPath);
        }`;
const source = readFileSync(target, "utf8").replaceAll("\r\n", "\n");

if (source.includes(replacement)) {
  console.log("Electron Builder NSIS extractor patch already applied.");
  process.exit(0);
}
if (!source.includes(original)) {
  throw new Error(
    "Unsupported Electron Builder version: NSIS uninstaller patch point was not found.",
  );
}

writeFileSync(target, source.replace(original, replacement), "utf8");
console.log("Applied non-executing NSIS uninstaller extraction patch.");
