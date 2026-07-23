import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import type { DatasetRun } from "../packages/contracts/src/jobs.ts";
import { createDefaultExperiment } from "../packages/contracts/src/experiment-validation.ts";
import { DatasetManager } from "../apps/desktop/src/main/datasets/dataset-manager.ts";
import { DatasetRunManager } from "../apps/desktop/src/main/jobs/dataset-run-manager.ts";
import {
  assertPairTransition,
  assertRunTransition,
} from "../apps/desktop/src/main/jobs/state-machine.ts";
import { DatasetValidator } from "../apps/desktop/src/main/datasets/validators.ts";

type Mutable<T> = {
  -readonly [Key in keyof T]: T[Key] extends object ? Mutable<T[Key]> : T[Key];
};

const experiment = (
  output: string,
  name: string,
  pairCount: number,
): Mutable<ReturnType<typeof createDefaultExperiment>> => {
  const config = structuredClone(
    createDefaultExperiment(output),
  ) as Mutable<ReturnType<typeof createDefaultExperiment>>;
  config.dataset.name = name;
  config.dataset.pairCount = pairCount;
  config.video.totalFrames = 3;
  config.violation.timing = {
    mode: "EXPLICIT_FRAMES",
    startFrame: 1,
    endFrame: 2,
  };
  return config;
};

const createManager = (): DatasetRunManager =>
  new DatasetRunManager({
    datasetManager: new DatasetManager(
      "0.7.0",
      resolve("taxonomy/physics_taxonomy.json"),
    ),
    windows: () => [],
    blenderVersion: () => "NOT_USED_M7_DUMMY",
  });

async function waitForTerminal(manager: DatasetRunManager): Promise<DatasetRun> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const run = manager.current();
    if (
      run !== null &&
      [
        "COMPLETED",
        "COMPLETED_WITH_FAILURES",
        "FAILED",
        "CANCELLED",
      ].includes(run.state)
    ) {
      return run;
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 10));
  }
  throw new Error("Dataset run did not reach a terminal state.");
}

test("state machines allow expected transitions and reject illegal ones", () => {
  assert.doesNotThrow(() => assertPairTransition("QUEUED", "PREPARING"));
  assert.doesNotThrow(() => assertPairTransition("PUBLISHING", "COMPLETED"));
  assert.throws(() => assertPairTransition("QUEUED", "COMPLETED"));
  assert.doesNotThrow(() => assertRunTransition("IDLE", "PREPARING_DATASET"));
  assert.doesNotThrow(() => assertRunTransition("RUNNING", "COMPLETED"));
  assert.throws(() => assertRunTransition("COMPLETED", "RUNNING"));
});

test("runs five dummy pair jobs in order through publication", async () => {
  const output = await mkdtemp(join(tmpdir(), "physynth-m7-success-"));
  const manager = createManager();
  const config = experiment(output, "m7_success", 5);
  const initial = manager.start({ experiment: config, failPairIndex: null });
  assert.deepEqual(
    initial.jobs.map(({ pairId }) => pairId),
    [
      "pair_000001",
      "pair_000002",
      "pair_000003",
      "pair_000004",
      "pair_000005",
    ],
  );
  const run = await waitForTerminal(manager);
  assert.equal(run.state, "COMPLETED");
  assert.equal(run.completedCount, 5);
  assert.equal(run.failedCount, 0);
  assert.equal(run.overallProgress, 100);
  assert.ok(run.jobs.every(({ state }) => state === "COMPLETED"));
  assert.ok(run.datasetDirectory !== null);
  if (run.datasetDirectory === null) return;
  assert.equal((await readdir(join(run.datasetDirectory, "samples"))).length, 5);
  assert.equal(
    (
      await readFile(join(run.datasetDirectory, "manifest.jsonl"), "utf8")
    )
      .trim()
      .split("\n").length,
    10,
  );
  assert.equal(
    (await new DatasetValidator().validate(run.datasetDirectory)).valid,
    true,
  );
});

test("failure injection excludes the failed pair from samples and manifest", async () => {
  const output = await mkdtemp(join(tmpdir(), "physynth-m7-failure-"));
  const manager = createManager();
  const config = experiment(output, "m7_failure", 5);
  manager.start({ experiment: config, failPairIndex: 3 });
  const run = await waitForTerminal(manager);
  assert.equal(run.state, "COMPLETED_WITH_FAILURES");
  assert.equal(run.completedCount, 4);
  assert.equal(run.failedCount, 1);
  assert.equal(run.jobs[2]?.state, "FAILED");
  assert.ok(run.datasetDirectory !== null);
  if (run.datasetDirectory === null) return;
  assert.deepEqual(
    (await readdir(join(run.datasetDirectory, "samples"))).sort(),
    ["pair_000001", "pair_000002", "pair_000004", "pair_000005"],
  );
  const manifest = await readFile(
    join(run.datasetDirectory, "manifest.jsonl"),
    "utf8",
  );
  assert.doesNotMatch(manifest, /pair_000003/);
  assert.equal(manifest.trim().split("\n").length, 8);
  assert.ok(
    (
      await readdir(
        join(run.datasetDirectory, ".staging", run.runId),
      )
    ).includes("pair_000003"),
  );
  assert.equal(
    (await new DatasetValidator().validate(run.datasetDirectory)).valid,
    true,
  );
});

test("cancellation marks queued jobs cancelled and publishes no partial pair", async () => {
  const output = await mkdtemp(join(tmpdir(), "physynth-m7-cancel-"));
  const manager = createManager();
  const config = experiment(output, "m7_cancel", 10);
  manager.start({ experiment: config, failPairIndex: null });
  const cancelling = manager.cancel();
  assert.equal(cancelling?.state, "CANCELLING");
  const run = await waitForTerminal(manager);
  assert.equal(run.state, "CANCELLED");
  assert.equal(run.completedCount, 0);
  assert.equal(run.cancelledCount, 10);
  assert.ok(run.jobs.every(({ state }) => state === "CANCELLED"));
  assert.ok(run.datasetDirectory !== null);
  if (run.datasetDirectory === null) return;
  assert.deepEqual(await readdir(join(run.datasetDirectory, "samples")), []);
  assert.equal(
    await readFile(join(run.datasetDirectory, "manifest.jsonl"), "utf8"),
    "",
  );
});
