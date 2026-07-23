import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { DatasetRun } from "../../packages/contracts/src/jobs.ts";
import { createDefaultExperiment } from "../../packages/contracts/src/experiment-validation.ts";
import { DatasetManager } from "../../apps/desktop/src/main/datasets/dataset-manager.ts";
import { DatasetValidator } from "../../apps/desktop/src/main/datasets/validators.ts";
import { DatasetRunManager } from "../../apps/desktop/src/main/jobs/dataset-run-manager.ts";

type Mutable<T> = {
  -readonly [Key in keyof T]: T[Key] extends object ? Mutable<T[Key]> : T[Key];
};

const failArgument = process.argv.find((argument) => argument.startsWith("--fail="));
const failPairIndex =
  failArgument === undefined ? null : Number(failArgument.split("=")[1]);
const output = await mkdtemp(join(tmpdir(), "physynth-m5-m7-integration-"));
const experiment = structuredClone(
  createDefaultExperiment(output),
) as Mutable<ReturnType<typeof createDefaultExperiment>>;
experiment.dataset.name =
  failPairIndex === null ? "integration_success" : "integration_failure";
experiment.dataset.pairCount = 5;
experiment.video.totalFrames = 4;
experiment.violation.timing = {
  mode: "EXPLICIT_FRAMES",
  startFrame: 2,
  endFrame: 3,
};

const manager = new DatasetRunManager({
  datasetManager: new DatasetManager(
    "0.7.0",
    resolve("taxonomy/physics_taxonomy.json"),
  ),
  windows: () => [],
  blenderVersion: () => "NOT_USED_M7_DUMMY",
});
manager.start({ experiment, failPairIndex });

const deadline = Date.now() + 15_000;
let run: DatasetRun | null = null;
while (Date.now() < deadline) {
  run = manager.current();
  if (
    run !== null &&
    ["COMPLETED", "COMPLETED_WITH_FAILURES", "FAILED", "CANCELLED"].includes(
      run.state,
    )
  ) {
    break;
  }
  await new Promise((resolveWait) => setTimeout(resolveWait, 10));
}

assert.ok(run !== null, "Dataset run status should exist.");
assert.ok(run.datasetDirectory !== null, "Dataset directory should be created.");
const datasetDirectory = run.datasetDirectory;
const expectedState =
  failPairIndex === null ? "COMPLETED" : "COMPLETED_WITH_FAILURES";
assert.equal(run.state, expectedState);
const datasetValidation = await new DatasetValidator().validate(datasetDirectory);
assert.equal(datasetValidation.valid, true, JSON.stringify(datasetValidation.issues));
const samples = (await readdir(join(datasetDirectory, "samples"))).sort();
const manifest = await readFile(join(datasetDirectory, "manifest.jsonl"), "utf8");
const manifestLines = manifest.split(/\r?\n/).filter(Boolean);

if (failPairIndex === null) {
  assert.equal(samples.length, 5);
  assert.equal(manifestLines.length, 10);
} else {
  const failedId = `pair_${String(failPairIndex).padStart(6, "0")}`;
  assert.equal(samples.length, 4);
  assert.equal(manifestLines.length, 8);
  assert.ok(!samples.includes(failedId));
  assert.doesNotMatch(manifest, new RegExp(failedId));
}

console.log(
  JSON.stringify(
    {
      state: run.state,
      datasetDirectory,
      completed: run.completedCount,
      failed: run.failedCount,
      publishedPairs: samples.length,
      manifestRecords: manifestLines.length,
      datasetValid: datasetValidation.valid,
      failureInjection: failPairIndex,
    },
    null,
    2,
  ),
);
