import assert from "node:assert/strict";
import {
  mkdtemp,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { createDefaultExperiment } from "../packages/contracts/src/experiment-validation.ts";
import type { DatasetMetadata } from "../packages/contracts/src/dataset.ts";
import { DatasetManager } from "../apps/desktop/src/main/datasets/dataset-manager.ts";
import {
  frameFileName,
  normalizeDatasetPath,
  pairId,
  sampleId,
} from "../apps/desktop/src/main/datasets/identifiers.ts";
import { derivePairSeed } from "../apps/desktop/src/main/datasets/reproducibility.ts";
import {
  assignPairSplits,
  splitForPair,
} from "../apps/desktop/src/main/datasets/splitting.ts";
import { DatasetValidator } from "../apps/desktop/src/main/datasets/validators.ts";

type Mutable<T> = {
  -readonly [Key in keyof T]: T[Key] extends object ? Mutable<T[Key]> : T[Key];
};

const smallExperiment = (output: string, name: string) => {
  const config = structuredClone(
    createDefaultExperiment(output),
  ) as Mutable<ReturnType<typeof createDefaultExperiment>>;
  config.dataset.name = name;
  config.dataset.pairCount = 2;
  config.video.totalFrames = 3;
  config.violation.timing = {
    mode: "EXPLICIT_FRAMES",
    startFrame: 1,
    endFrame: 2,
  };
  return config;
};

test("formats pair, sample, frame, and portable paths deterministically", () => {
  assert.equal(pairId(1), "pair_000001");
  assert.equal(pairId(999999), "pair_999999");
  assert.equal(sampleId("pair_000001", "incorrect"), "pair_000001_incorrect");
  assert.equal(frameFileName(1), "frame_000001.png");
  assert.equal(
    normalizeDatasetPath("samples\\pair_000001", "correct/video.mp4"),
    "samples/pair_000001/correct/video.mp4",
  );
  assert.throws(() => pairId(0));
});

test("derives stable hash-based pair seeds", () => {
  assert.equal(derivePairSeed(42, 1), derivePairSeed(42, 1));
  assert.notEqual(derivePairSeed(42, 1), derivePairSeed(42, 2));
  assert.notEqual(derivePairSeed(42, 1), derivePairSeed(43, 1));
  assert.ok(derivePairSeed(42, 1) >= 0);
  assert.ok(derivePairSeed(42, 1) <= 0xffff_ffff);
});

test("assigns order-independent deterministic pair-safe splits", () => {
  const ids = ["pair_000001", "pair_000002", "pair_000003"];
  const settings = { train: 70, validation: 15, test: 15 };
  const forward = assignPairSplits(ids, 42, settings);
  const reverse = assignPairSplits([...ids].reverse(), 42, settings);
  for (const id of ids) {
    assert.equal(forward[id], reverse[id]);
    assert.equal(forward[id], splitForPair(id, 42, settings));
  }
});

test("stages, validates, atomically publishes, and indexes dummy pairs", async () => {
  const output = await mkdtemp(join(tmpdir(), "physynth-m6-"));
  const config = smallExperiment(output, "m6_success");
  const manager = new DatasetManager(
    "0.7.0",
    resolve("taxonomy/physics_taxonomy.json"),
  );
  const context = await manager.initialize(config, "run_test");
  for (let index = 1; index <= 2; index += 1) {
    const built = await manager.buildDummyPair({
      context,
      runId: "run_test",
      pairIndex: index,
      blenderVersion: "Blender 5.1.2",
    });
    assert.equal(
      (await manager.validateStagedPair(built.stagingDirectory, built.pair))
        .valid,
      true,
    );
    await manager.publishPair(context, built.stagingDirectory, built.pair);
  }

  const result = await new DatasetValidator().validate(context.rootDirectory);
  assert.deepEqual(result, { valid: true, issues: [] });
  assert.deepEqual(
    (await readdir(join(context.rootDirectory, "samples"))).sort(),
    ["pair_000001", "pair_000002"],
  );
  const manifestLines = (
    await readFile(join(context.rootDirectory, "manifest.jsonl"), "utf8")
  )
    .trim()
    .split("\n");
  assert.equal(manifestLines.length, 4);
  assert.ok(manifestLines.every((line) => !line.includes("\\\\")));
  const metadata = JSON.parse(
    await readFile(join(context.rootDirectory, "dataset.json"), "utf8"),
  ) as DatasetMetadata;
  assert.equal(metadata.published_pair_count, 2);
});

test("failed staged validation blocks publication and manifest mutation", async () => {
  const output = await mkdtemp(join(tmpdir(), "physynth-m6-fail-"));
  const config = smallExperiment(output, "m6_failure");
  const manager = new DatasetManager(
    "0.7.0",
    resolve("taxonomy/physics_taxonomy.json"),
  );
  const context = await manager.initialize(config, "run_failure");
  const built = await manager.buildDummyPair({
    context,
    runId: "run_failure",
    pairIndex: 1,
    blenderVersion: "Blender 5.1.2",
    intentionallyInvalid: true,
  });
  const validation = await manager.validateStagedPair(
    built.stagingDirectory,
    built.pair,
  );
  assert.equal(validation.valid, false);
  await assert.rejects(
    manager.publishPair(context, built.stagingDirectory, built.pair),
  );
  assert.equal(
    (await readFile(join(context.rootDirectory, "manifest.jsonl"), "utf8")),
    "",
  );
  assert.deepEqual(await readdir(join(context.rootDirectory, "samples")), []);
  assert.ok(
    (await readdir(join(context.rootDirectory, ".staging", "run_failure")))
      .includes("pair_000001"),
  );
});

test("dataset validator rejects invalid annotation frame references", async () => {
  const output = await mkdtemp(join(tmpdir(), "physynth-m6-frame-"));
  const config = smallExperiment(output, "m6_bad_frame");
  const manager = new DatasetManager(
    "0.7.0",
    resolve("taxonomy/physics_taxonomy.json"),
  );
  const context = await manager.initialize(config, "run_frame");
  const built = await manager.buildDummyPair({
    context,
    runId: "run_frame",
    pairIndex: 1,
    blenderVersion: "Blender 5.1.2",
  });
  const annotationPath = join(
    built.stagingDirectory,
    "incorrect",
    "annotation.json",
  );
  const annotation = JSON.parse(await readFile(annotationPath, "utf8")) as {
    temporal: { violation_end_frame: number };
  };
  annotation.temporal.violation_end_frame = 99;
  await writeFile(annotationPath, JSON.stringify(annotation), "utf8");
  const result = await manager.validateStagedPair(
    built.stagingDirectory,
    built.pair,
  );
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(({ code }) => code === "FRAME_RANGE"));
});
