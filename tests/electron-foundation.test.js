import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(path, "utf8");

test("BrowserWindow enables the required Electron isolation controls", async () => {
  const source = await read("apps/desktop/src/main/window-options.ts");
  assert.match(source, /contextIsolation:\s*true/);
  assert.match(source, /nodeIntegration:\s*false/);
  assert.match(source, /sandbox:\s*true/);
  assert.match(source, /webSecurity:\s*true/);
});

test("preload exposes a narrow named API without raw Node primitives", async () => {
  const source = await read("apps/desktop/src/preload/index.ts");
  assert.match(source, /exposeInMainWorld\("physynth", api\)/);
  assert.match(source, /getAppInfo/);
  assert.doesNotMatch(source, /child_process|readFile|writeFile|exec\(|spawn\(/);
});

test("renderer has a restrictive content security policy", async () => {
  const html = await read("apps/desktop/src/renderer/index.html");
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /default-src 'self'/);
  assert.doesNotMatch(html, /https:\/\/fonts\./);
});

test("desktop build keeps main, preload, and renderer outputs separate", async () => {
  const config = await read("electron.vite.config.ts");
  assert.match(config, /dist\/main/);
  assert.match(config, /dist\/preload/);
  assert.match(config, /dist\/renderer/);
});

test("sandboxed preload is bundled as CommonJS for packaged Electron", async () => {
  const config = await read("electron.vite.config.ts");
  const main = await read("apps/desktop/src/main/index.ts");
  assert.match(config, /format:\s*"cjs"/);
  assert.match(config, /entryFileNames:\s*"\[name\]\.cjs"/);
  assert.match(main, /\.\.\/preload\/index\.cjs/);
  assert.doesNotMatch(main, /\.\.\/preload\/index\.mjs/);
});

test("macOS packaging builds native DMGs without weakening Electron boundaries", async () => {
  const builder = await read("electron-builder.yml");
  const workflow = await read(".github/workflows/build-macos.yml");
  const packageJson = JSON.parse(await read("package.json"));
  assert.match(builder, /target:\s*dmg/);
  assert.match(workflow, /arch:\s*x64/);
  assert.match(workflow, /arch:\s*arm64/);
  assert.match(workflow, /macos-15-intel/);
  assert.match(workflow, /runner:\s*macos-15/);
  assert.match(workflow, /CSC_IDENTITY_AUTO_DISCOVERY:\s*"false"/);
  assert.equal(packageJson.scripts["dist:mac"], "npm run build && electron-builder --mac dmg");
});
