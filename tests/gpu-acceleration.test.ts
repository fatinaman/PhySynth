import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createDefaultExperiment, validateExperimentConfig } from "../packages/contracts/src/experiment-validation.ts";
import { migrateExperimentConfig } from "../apps/desktop/src/main/experiments/experiment-storage.ts";
import { createPairScenario } from "../apps/desktop/src/main/generators/collision-scenario.ts";
import {
  preferredVideoEncoder,
  resolvePackagedExecutablePath,
} from "../apps/desktop/src/main/generators/blender-pair-runner.ts";

function collisionExperiment() {
  const base = createDefaultExperiment("C:\\datasets");
  return {
    ...base,
    source: { type: "BUILT_IN_TEMPLATE" as const, templateId: "RANDOM_COLLISION", templateVersion: "1.0.0", parameters: {} },
    video: { ...base.video, totalFrames: 48, fps: 24, fpsPreset: 24 as const, resolution: { preset: "CUSTOM" as const, width: 320, height: 240 } },
    violation: { majorCategory: "TEMPORAL_CAUSAL" as const, subtype: "EFFECT_BEFORE_CAUSE", timing: { mode: "TEMPORAL_RATIO" as const, minPercent: 10, maxPercent: 15 } },
  };
}

test("GPU acceleration is enabled by default and required by the render contract", () => {
  const config = createDefaultExperiment("C:\\datasets");
  assert.equal(config.render.useGpu, true);
  assert.deepEqual(validateExperimentConfig(config), []);
  const missing = structuredClone(config) as unknown as { render: Record<string, unknown> };
  delete missing.render.useGpu;
  assert.ok(validateExperimentConfig(missing).some(({ path }) => path === "render"));
});

test("legacy schema 1.0 experiments migrate to GPU enabled", () => {
  const legacy = structuredClone(createDefaultExperiment("C:\\datasets")) as unknown as { render: Record<string, unknown> };
  delete legacy.render.useGpu;
  const migrated = migrateExperimentConfig(legacy) as ReturnType<typeof createDefaultExperiment>;
  assert.equal(migrated.render.useGpu, true);
  assert.deepEqual(validateExperimentConfig(migrated), []);
});

test("collision scenarios preserve engine, samples, and GPU preference", () => {
  const config = collisionExperiment();
  config.render = { ...config.render, engine: "CYCLES", samples: 19, useGpu: false };
  const scenario = createPairScenario(config, 1);
  assert.deepEqual(scenario.render, { engine: "CYCLES", samples: 19, codec: "H264", use_gpu: false });
  assert.equal(scenario.generator_version, "1.1.0");
});

test("NVENC is preferred only when GPU use and encoder availability agree", () => {
  assert.equal(preferredVideoEncoder(true, true), "h264_nvenc");
  assert.equal(preferredVideoEncoder(true, false), "libx264");
  assert.equal(preferredVideoEncoder(false, true), "libx264");
});

test("packaged FFmpeg resolves from the ASAR archive to its unpacked executable", () => {
  assert.equal(
    resolvePackagedExecutablePath(String.raw`C:\PhySynth\resources\app.asar\node_modules\ffmpeg-static\ffmpeg.exe`),
    String.raw`C:\PhySynth\resources\app.asar.unpacked\node_modules\ffmpeg-static\ffmpeg.exe`,
  );
  assert.equal(
    resolvePackagedExecutablePath("/opt/PhySynth/resources/app.asar/node_modules/ffmpeg-static/ffmpeg"),
    "/opt/PhySynth/resources/app.asar.unpacked/node_modules/ffmpeg-static/ffmpeg",
  );
  assert.equal(
    resolvePackagedExecutablePath(String.raw`C:\dev\node_modules\ffmpeg-static\ffmpeg.exe`),
    String.raw`C:\dev\node_modules\ffmpeg-static\ffmpeg.exe`,
  );
  assert.equal(resolvePackagedExecutablePath(null), null);
});

test("Blender GPU setup prefers OptiX and safely falls back while spawn remains shell-free", async () => {
  const blender = await readFile("blender/generators/collision/generator.py", "utf8");
  const runner = await readFile("apps/desktop/src/main/generators/blender-pair-runner.ts", "utf8");
  assert.match(blender, /\("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"\)/);
  assert.match(blender, /scene\.cycles\.device = "GPU"/);
  assert.match(blender, /taa_render_samples = samples/);
  assert.match(blender, /CPU_FALLBACK/);
  assert.match(runner, /h264_nvenc/);
  assert.match(runner, /fallbackReason/);
  assert.match(runner, /shell:\s*false/);
  assert.doesNotMatch(runner, /exec\(|execSync|spawnSync/);
});
