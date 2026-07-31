import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path: string): Promise<string> => readFile(path, "utf8");

test("every visible workspace route has a functional page", async () => {
  const app = await read("apps/desktop/src/renderer/src/App.tsx");
  for (const page of [
    "Dashboard",
    "GeneratorPage",
    "TemplatesPage",
    "CustomScriptPage",
    "ExperimentPage",
    "AnnotationsPage",
    "JobQueuePage",
    "DatasetBrowserPage",
    "SettingsPage",
  ]) {
    assert.match(app, new RegExp(`<${page}\\b`), `${page} is not routed`);
  }
  assert.doesNotMatch(app, /PlaceholderPage/);
});

test("functional workspaces use only purpose-specific desktop operations", async () => {
  const sources = await Promise.all([
    read("apps/desktop/src/renderer/src/pages/GeneratorPage.tsx"),
    read("apps/desktop/src/renderer/src/pages/TemplatesPage.tsx"),
    read("apps/desktop/src/renderer/src/pages/AnnotationsPage.tsx"),
    read("apps/desktop/src/renderer/src/pages/SettingsPage.tsx"),
  ]);
  const combined = sources.join("\n");
  assert.match(combined, /createDatasetContractTestRun/);
  assert.match(combined, /chooseExperimentOutputDirectory/);
  assert.match(combined, /detectBlender/);
  assert.match(combined, /locateBlender/);
  assert.match(combined, /runRuntimeTest/);
  assert.doesNotMatch(combined, /node:fs|child_process|exec\(|spawn\(|readFile|writeFile/);
});

test("real generation is guarded by Blender, template, and experiment readiness", async () => {
  const generator = await read("apps/desktop/src/renderer/src/pages/GeneratorPage.tsx");
  const queue = await read("apps/desktop/src/renderer/src/pages/JobQueuePage.tsx");
  assert.match(generator, /blenderAvailable && physicsTemplate !== null && issues\.length === 0/);
  assert.match(generator, /workerType:\s*"BLENDER_COLLISION"|start\("BLENDER_COLLISION"\)/);
  assert.match(queue, /blenderAvailable && physicsTemplate !== null/);
  assert.match(queue, /Custom scripts remain validation-only|custom scripts remain validation-only/i);
});

test("template selection installs the supported deterministic source", async () => {
  const templates = await read("apps/desktop/src/renderer/src/pages/TemplatesPage.tsx");
  assert.match(templates, /PHYSICS_TEMPLATES\.map/);
  assert.match(templates, /useTemplate\(template\.id\)/);
  assert.match(templates, /templateVersion:\s*template\.version/);
  assert.match(templates, /subtype:\s*"EFFECT_BEFORE_CAUSE"/);
});
