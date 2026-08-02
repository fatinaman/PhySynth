import assert from "node:assert/strict";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createDefaultExperiment } from "../../packages/contracts/src/experiment-validation.ts";
import type { ExperimentConfig } from "../../packages/contracts/src/experiment.ts";
import type { DatasetRun } from "../../packages/contracts/src/jobs.ts";
import { isPhysicsTemplateId, type PhysicsTemplateId } from "../../packages/contracts/src/templates.ts";
import { discoverBlender } from "../../apps/desktop/src/main/blender/discovery.ts";
import { DatasetManager } from "../../apps/desktop/src/main/datasets/dataset-manager.ts";
import { DatasetValidator } from "../../apps/desktop/src/main/datasets/validators.ts";
import { BlenderPairRunner } from "../../apps/desktop/src/main/generators/blender-pair-runner.ts";
import { DatasetRunManager } from "../../apps/desktop/src/main/jobs/dataset-run-manager.ts";

const failureMode = process.argv.includes("--failure");
const cyclesGpuMode = process.argv.includes("--cycles-gpu");
const templateArgument = process.argv.find((value) => value.startsWith("--template="));
const templateValue = templateArgument?.slice("--template=".length) ?? "RANDOM_COLLISION";
if (!isPhysicsTemplateId(templateValue)) {
  throw new Error("Unsupported integration template: " + templateValue);
}
const templateId: PhysicsTemplateId = templateValue;
const templateMode = templateId !== "RANDOM_COLLISION";
const pairCount = cyclesGpuMode || templateMode ? 1 : failureMode ? 1 : 2;
const totalFrames = cyclesGpuMode ? 16 : templateMode ? 32 : 48;
const width = cyclesGpuMode || templateMode ? 160 : 320;
const height = cyclesGpuMode || templateMode ? 120 : 240;
const installation = await discoverBlender({ savedPath: null });
if (installation === null) {
  console.error("Real collision integration failed: Blender was not found.");
  process.exitCode = 2;
} else {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outputLabel = cyclesGpuMode ? "cycles-gpu" : failureMode ? "failure" : templateMode ? templateId.toLowerCase() : "acceptance";
  const outputRoot = resolve("test-output", "m8-m10-" + outputLabel + "-" + stamp);
  await mkdir(outputRoot, { recursive: true });
  const base = createDefaultExperiment(outputRoot);
  const selected = [
    "VALIDITY",
    "MAJOR_CATEGORY",
    "VIOLATION_SUBTYPE",
    "VIOLATION_START_FRAME",
    "VIOLATION_END_FRAME",
    "CAUSE_FRAME",
    "EXPECTED_EFFECT_FRAME",
    "OBSERVED_EFFECT_FRAME",
    "OBJECT_IDS",
    "OBJECT_CLASSES",
    "OBJECT_TRANSFORMS",
    "OBJECT_VELOCITY",
    "BOUNDING_BOXES_2D",
    "OBJECT_TRACKS",
    "SAMPLE_SEED",
    "BLENDER_VERSION",
    "SCRIPT_HASH",
    "SIMULATION_PARAMETERS",
    "RENDER_SETTINGS",
  ] as const;
  const experiment: ExperimentConfig = {
    ...base,
    experimentId: cyclesGpuMode ? "experiment_cycles_gpu" : templateMode ? "experiment_" + templateId.toLowerCase() : "experiment_m8_m10_acceptance",
    experimentName: cyclesGpuMode ? "Cycles GPU Integration" : templateMode ? templateId + " Integration" : "M8-M10 Acceptance",
    dataset: {
      ...base.dataset,
      name: cyclesGpuMode ? "real_collision_cycles_gpu" : failureMode ? "real_collision_failure" : templateMode ? "real_" + templateId.toLowerCase() : "real_collision_acceptance",
      pairCount,
      seed: 42,
    },
    source: failureMode
      ? {
          type: "CUSTOM_SCRIPT",
          scriptId: "unsupported_real_test",
          scriptName: "unsupported.py",
          source: "import bpy\n",
          scriptSha256: "a".repeat(64),
        }
      : {
          type: "BUILT_IN_TEMPLATE",
          templateId,
          templateVersion: "1.0.0",
          parameters: {},
        },
    video: {
      totalFrames,
      fps: 24,
      fpsPreset: 24,
      resolution: { preset: "CUSTOM", width, height },
    },
    violation: {
      majorCategory: "TEMPORAL_CAUSAL",
      subtype: "EFFECT_BEFORE_CAUSE",
      timing: { mode: "TEMPORAL_RATIO", minPercent: 10, maxPercent: 15 },
    },
    annotations: { selected },
    render: {
      engine: cyclesGpuMode ? "CYCLES" : "BLENDER_EEVEE_NEXT",
      samples: cyclesGpuMode ? 2 : 4,
      codec: "H264",
      useGpu: true,
    },
    execution: { concurrency: 1 },
  };
  const manager = new DatasetRunManager({
    datasetManager: new DatasetManager(
      "0.10.0",
      resolve("taxonomy/physics_taxonomy.json"),
    ),
    windows: () => [],
    blenderVersion: () => installation.version.raw,
    blenderPairRunner: new BlenderPairRunner({
      bootstrapPath: resolve("blender/runtime/bootstrap.py"),
      generatorSourcePath: resolve(
        "blender/generators/collision/generator.py",
      ),
      installation: () => installation,
    }),
  });
  manager.start({
    experiment,
    workerType: "BLENDER_COLLISION",
    failPairIndex: null,
  });
  let run: DatasetRun | null = null;
  const deadline = Date.now() + 20 * 60_000;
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
    await new Promise((resolveWait) => setTimeout(resolveWait, 500));
  }
  assert.ok(run !== null, "Dataset run never started.");
  assert.ok(run!.datasetDirectory !== null, "Dataset directory was not created.");
  const datasetDirectory = run!.datasetDirectory!;
  if (failureMode) {
    assert.equal(run!.state, "COMPLETED_WITH_FAILURES");
    assert.equal(run!.failedCount, 1);
    assert.deepEqual(await readdir(join(datasetDirectory, "samples")), []);
    console.log(JSON.stringify({ state: run!.state, datasetDirectory }, null, 2));
  } else {
    assert.equal(run!.state, "COMPLETED", run!.error ?? run!.jobs.map((job) => job.error).join("\n"));
    assert.equal(run!.completedCount, pairCount);
    const manifest = (await readFile(join(datasetDirectory, "manifest.jsonl"), "utf8"))
      .trim()
      .split(/\r?\n/);
    assert.equal(manifest.length, pairCount * 2);
    for (let pairIndex = 1; pairIndex <= pairCount; pairIndex += 1) {
      const pairId = `pair_${String(pairIndex).padStart(6, "0")}`;
      const pairDirectory = join(datasetDirectory, "samples", pairId);
      const parameters = JSON.parse(
        await readFile(join(pairDirectory, "parameters.json"), "utf8"),
      ) as { pair_seed: number; camera: unknown; light: unknown; objects: { object_id: string }[] };
      for (const variant of ["correct", "incorrect"] as const) {
        const variantDirectory = join(pairDirectory, variant);
        assert.ok((await stat(join(variantDirectory, "video.mp4"))).size > 1_024);
        assert.equal(
          (await readdir(join(variantDirectory, "frames"))).length,
          totalFrames,
        );
        const annotation = JSON.parse(
          await readFile(join(variantDirectory, "annotation.json"), "utf8"),
        ) as {
          temporal: {
            cause_frame: number;
            observed_effect_frame: number;
            violation_start_frame: number | null;
            violation_end_frame: number | null;
          };
          objects: { object_id: string }[];
          frames: {
            objects: {
              object_id: string;
              bbox_2d: {
                x_min: number;
                y_min: number;
                x_max: number;
                y_max: number;
              } | null;
            }[];
          }[];
          render: {
            gpu_requested: boolean;
            gpu_enabled: boolean;
            gpu_backend: string;
            video_encoder: string;
            video_hardware_accelerated: boolean;
          };
          reproducibility: {
            pair_seed: number;
            scenario_parameters: { camera: unknown; light: unknown };
          };
        };
        assert.deepEqual(
          annotation.objects.map(({ object_id }) => object_id),
          parameters.objects.map(({ object_id }) => object_id),
        );
        assert.equal(annotation.frames.length, totalFrames);
        assert.equal(annotation.reproducibility.pair_seed, parameters.pair_seed);
        assert.deepEqual(annotation.reproducibility.scenario_parameters.camera, parameters.camera);
        assert.deepEqual(annotation.reproducibility.scenario_parameters.light, parameters.light);
        if (cyclesGpuMode) {
          assert.equal(annotation.render.gpu_requested, true);
          assert.equal(annotation.render.gpu_enabled, true);
          assert.ok(["OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"].includes(annotation.render.gpu_backend));
          assert.equal(annotation.render.video_encoder, "h264_nvenc");
          assert.equal(annotation.render.video_hardware_accelerated, true);
        }
        for (const frame of annotation.frames) {
          for (const object of frame.objects) {
            if (object.bbox_2d === null) continue;
            assert.ok(object.bbox_2d.x_min >= 0 && object.bbox_2d.x_max < width);
            assert.ok(object.bbox_2d.y_min >= 0 && object.bbox_2d.y_max < height);
          }
        }
        if (variant === "incorrect") {
          assert.ok(
            annotation.temporal.observed_effect_frame <
              annotation.temporal.cause_frame,
          );
          assert.ok(
            annotation.temporal.violation_start_frame! <=
              annotation.temporal.violation_end_frame!,
          );
        }
      }
    }
    const validation = await new DatasetValidator().validate(datasetDirectory);
    assert.equal(validation.valid, true, JSON.stringify(validation.issues));
    await mkdir(resolve("test-output"), { recursive: true });
    await writeFile(
      resolve("test-output", "LATEST_REAL_DATASET.txt"),
      `${datasetDirectory}\n`,
      "utf8",
    );
    console.log(
      JSON.stringify(
        {
          state: run!.state,
          publishedPairs: run!.completedCount,
          manifestRecords: manifest.length,
          datasetValid: validation.valid,
          datasetDirectory,
          inspectVideo: join(
            datasetDirectory,
            "samples",
            "pair_000001",
            "incorrect",
            "video.mp4",
          ),
        },
        null,
        2,
      ),
    );
  }
}

