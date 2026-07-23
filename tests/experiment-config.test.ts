import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createHash } from "node:crypto";
import {
  createDefaultExperiment,
  validateExperimentConfig,
} from "../packages/contracts/src/experiment-validation.ts";
import {
  loadExperimentFile,
  saveExperimentFile,
} from "../apps/desktop/src/main/experiments/experiment-storage.ts";

type DeepMutable<T> = {
  -readonly [Key in keyof T]: T[Key] extends object
    ? DeepMutable<T[Key]>
    : T[Key];
};

const clone = <T>(value: T): DeepMutable<T> =>
  structuredClone(value) as DeepMutable<T>;

test("default experiment is valid and uses research defaults", () => {
  const config = createDefaultExperiment("C:\\datasets");
  assert.deepEqual(validateExperimentConfig(config), []);
  assert.equal(config.dataset.pairCount, 100);
  assert.equal(config.dataset.seed, 42);
  assert.equal(config.video.fps, 30);
  assert.equal(config.video.totalFrames, 120);
  assert.deepEqual(config.video.resolution, {
    preset: "720P",
    width: 1280,
    height: 720,
  });
  assert.deepEqual(config.splits, { train: 70, validation: 15, test: 15 });
});

test("validates dataset balance independently from temporal ratio", () => {
  const config = clone(createDefaultExperiment("/datasets"));
  config.dataset.balance.validPercent = 70;
  config.dataset.balance.invalidPercent = 20;
  config.violation.timing = {
    mode: "TEMPORAL_RATIO",
    minPercent: 10,
    maxPercent: 30,
  };
  const issues = validateExperimentConfig(config);
  assert.ok(issues.some(({ path }) => path === "dataset.balance"));
  assert.ok(!issues.some(({ code }) => code === "TEMPORAL_RATIO"));
});

test("validates explicit, random-range, and temporal-ratio timing", () => {
  const explicit = clone(createDefaultExperiment("/datasets"));
  explicit.violation.timing = {
    mode: "EXPLICIT_FRAMES",
    startFrame: 10,
    endFrame: 121,
  };
  assert.ok(
    validateExperimentConfig(explicit).some(
      ({ code }) => code === "FRAME_RANGE",
    ),
  );

  const random = clone(createDefaultExperiment("/datasets"));
  random.violation.timing = {
    mode: "RANDOM_RANGE",
    startMin: 100,
    startMax: 110,
    durationMin: 5,
    durationMax: 20,
  };
  assert.ok(
    validateExperimentConfig(random).some(
      ({ code }) => code === "RANDOM_RANGE",
    ),
  );

  const ratio = clone(createDefaultExperiment("/datasets"));
  ratio.violation.timing = {
    mode: "TEMPORAL_RATIO",
    minPercent: 40,
    maxPercent: 20,
  };
  assert.ok(
    validateExperimentConfig(ratio).some(
      ({ code }) => code === "TEMPORAL_RATIO",
    ),
  );
});

test("validates split sum, FPS, resolution, pair count, and concurrency", () => {
  const config = clone(createDefaultExperiment("/datasets"));
  config.splits.train = 60;
  config.video.fps = 241;
  config.video.resolution = { preset: "CUSTOM", width: 2, height: 2 };
  config.dataset.pairCount = 0;
  config.execution.concurrency = 0;
  const paths = new Set(validateExperimentConfig(config).map(({ path }) => path));
  assert.ok(paths.has("splits"));
  assert.ok(paths.has("video.fps"));
  assert.ok(paths.has("video.resolution"));
  assert.ok(paths.has("dataset.pairCount"));
  assert.ok(paths.has("execution.concurrency"));
});

test("rejects unknown annotation IDs and accepts very large pair counts", () => {
  const config = clone(createDefaultExperiment("/datasets"));
  config.dataset.pairCount = 1_000_000;
  config.annotations.selected = ["VALIDITY", "DEPTH" as never];
  const issues = validateExperimentConfig(config);
  assert.ok(issues.some(({ code }) => code === "ANNOTATION_ID"));
  assert.ok(!issues.some(({ path }) => path === "dataset.pairCount"));
});

test("custom script persistence verifies SHA-256 and round trips", async () => {
  const directory = await mkdtemp(join(tmpdir(), "physynth-m5-"));
  const file = join(directory, "experiment.physynth.json");
  const config = clone(createDefaultExperiment(directory));
  const source = "print('trusted test')";
  config.source = {
    type: "CUSTOM_SCRIPT",
    scriptId: "script_001",
    scriptName: "Test",
    source,
    scriptSha256: createHash("sha256").update(source).digest("hex"),
  };
  const saved = await saveExperimentFile(file, config);
  assert.equal(saved.ok, true);
  const loaded = await loadExperimentFile(file);
  assert.equal(loaded.ok, true);
  if (loaded.ok) assert.deepEqual(loaded.config, config);
  assert.match(await readFile(file, "utf8"), /"schemaVersion": "1.0"/);
});

test("load rejects invalid JSON and unsupported schemas", async () => {
  const directory = await mkdtemp(join(tmpdir(), "physynth-m5-invalid-"));
  const file = join(directory, "bad.physynth.json");
  await writeFile(file, "{bad", "utf8");
  assert.equal((await loadExperimentFile(file)).ok, false);
  await writeFile(
    file,
    JSON.stringify({
      ...createDefaultExperiment(directory),
      schemaVersion: "2.0",
    }),
  );
  const result = await loadExperimentFile(file);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, "EXPERIMENT_SCHEMA_UNSUPPORTED");
});
