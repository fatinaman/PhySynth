import {
  ANNOTATION_IDS,
  type AnnotationId,
  type ExperimentConfig,
  type ValidationIssue,
} from "./experiment.js";

const annotationIds = new Set<string>(ANNOTATION_IDS);
const presetResolutions = {
  "480P": [854, 480],
  "720P": [1280, 720],
  "1080P": [1920, 1080],
} as const;

function issue(
  issues: ValidationIssue[],
  path: string,
  code: string,
  message: string,
): void {
  issues.push({ path, code, message });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateExperimentConfig(
  value: unknown,
): readonly ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(value)) {
    return [
      {
        path: "$",
        code: "TYPE",
        message: "Experiment configuration must be an object.",
      },
    ];
  }
  if (value.schemaVersion !== "1.0") {
    issue(
      issues,
      "schemaVersion",
      "SCHEMA_UNSUPPORTED",
      "Only experiment schema version 1.0 is supported.",
    );
  }
  for (const key of ["experimentId", "experimentName"] as const) {
    if (typeof value[key] !== "string" || value[key].trim() === "") {
      issue(issues, key, "REQUIRED", `${key} is required.`);
    }
  }

  const dataset = value.dataset;
  if (!isRecord(dataset)) {
    issue(issues, "dataset", "TYPE", "Dataset settings are required.");
  } else {
    if (typeof dataset.name !== "string" || dataset.name.trim() === "") {
      issue(issues, "dataset.name", "REQUIRED", "Dataset name is required.");
    }
    if (!Number.isSafeInteger(dataset.pairCount) || Number(dataset.pairCount) < 1) {
      issue(
        issues,
        "dataset.pairCount",
        "RANGE",
        "Pair count must be an integer of at least 1.",
      );
    }
    if (!Number.isSafeInteger(dataset.seed)) {
      issue(issues, "dataset.seed", "TYPE", "Dataset seed must be an integer.");
    }
    if (!isRecord(dataset.balance)) {
      issue(issues, "dataset.balance", "TYPE", "Dataset balance is required.");
    } else {
      const valid = dataset.balance.validPercent;
      const invalid = dataset.balance.invalidPercent;
      if (
        typeof valid !== "number" ||
        typeof invalid !== "number" ||
        valid < 0 ||
        invalid < 0 ||
        valid > 100 ||
        invalid > 100 ||
        valid + invalid !== 100
      ) {
        issue(
          issues,
          "dataset.balance",
          "SUM",
          "Valid and invalid dataset percentages must sum to 100.",
        );
      }
    }
  }

  const video = value.video;
  let totalFrames = 0;
  if (!isRecord(video)) {
    issue(issues, "video", "TYPE", "Video settings are required.");
  } else {
    totalFrames =
      typeof video.totalFrames === "number" ? video.totalFrames : 0;
    if (!Number.isSafeInteger(video.totalFrames) || totalFrames < 1) {
      issue(
        issues,
        "video.totalFrames",
        "RANGE",
        "Total frames must be a positive integer.",
      );
    }
    if (
      typeof video.fps !== "number" ||
      !Number.isFinite(video.fps) ||
      video.fps < 1 ||
      video.fps > 240
    ) {
      issue(issues, "video.fps", "RANGE", "FPS must be between 1 and 240.");
    }
    if (
      ![24, 25, 30, "CUSTOM"].includes(
        video.fpsPreset as 24 | 25 | 30 | "CUSTOM",
      ) ||
      (video.fpsPreset !== "CUSTOM" && video.fpsPreset !== video.fps)
    ) {
      issue(
        issues,
        "video.fpsPreset",
        "PRESET_MISMATCH",
        "FPS preset must match FPS or be CUSTOM.",
      );
    }
    if (!isRecord(video.resolution)) {
      issue(
        issues,
        "video.resolution",
        "TYPE",
        "Video resolution is required.",
      );
    } else {
      const { preset, width, height } = video.resolution;
      if (
        typeof width !== "number" ||
        typeof height !== "number" ||
        !Number.isSafeInteger(width) ||
        !Number.isSafeInteger(height) ||
        width < 16 ||
        height < 16 ||
        width > 16384 ||
        height > 16384
      ) {
        issue(
          issues,
          "video.resolution",
          "RANGE",
          "Resolution must use integer dimensions between 16 and 16384.",
        );
      } else if (
        typeof preset === "string" &&
        preset in presetResolutions &&
        (width !==
          presetResolutions[preset as keyof typeof presetResolutions][0] ||
          height !==
            presetResolutions[preset as keyof typeof presetResolutions][1])
      ) {
        issue(
          issues,
          "video.resolution",
          "PRESET_MISMATCH",
          "Preset resolution dimensions do not match the selected preset.",
        );
      } else if (
        !["480P", "720P", "1080P", "CUSTOM"].includes(String(preset))
      ) {
        issue(
          issues,
          "video.resolution.preset",
          "ENUM",
          "Resolution preset is invalid.",
        );
      }
    }
  }

  const violation = value.violation;
  if (!isRecord(violation) || !isRecord(violation.timing)) {
    issue(
      issues,
      "violation",
      "TYPE",
      "Violation settings and timing are required.",
    );
  } else {
    if (
      !["RIGID_BODY", "LIGHTING_SHADOW", "TEMPORAL_CAUSAL"].includes(
        String(violation.majorCategory),
      ) ||
      typeof violation.subtype !== "string" ||
      violation.subtype.trim() === ""
    ) {
      issue(
        issues,
        "violation",
        "TAXONOMY",
        "Violation category and subtype are required.",
      );
    }
    const timing = violation.timing;
    switch (timing.mode) {
      case "EXPLICIT_FRAMES": {
        const start = timing.startFrame;
        const end = timing.endFrame;
        if (
          !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end) ||
          Number(start) < 1 ||
          Number(start) > Number(end) ||
          Number(end) > totalFrames
        ) {
          issue(
            issues,
            "violation.timing",
            "FRAME_RANGE",
            "Explicit timing must satisfy 1 <= start <= end <= total frames.",
          );
        }
        break;
      }
      case "RANDOM_RANGE": {
        const startMin = Number(timing.startMin);
        const startMax = Number(timing.startMax);
        const durationMin = Number(timing.durationMin);
        const durationMax = Number(timing.durationMax);
        if (
          ![startMin, startMax, durationMin, durationMax].every(
            Number.isSafeInteger,
          ) ||
          startMin < 1 ||
          startMin > startMax ||
          durationMin < 1 ||
          durationMin > durationMax ||
          startMax + durationMax - 1 > totalFrames
        ) {
          issue(
            issues,
            "violation.timing",
            "RANDOM_RANGE",
            "Random timing must fit completely within the video.",
          );
        }
        break;
      }
      case "TEMPORAL_RATIO": {
        const min = timing.minPercent;
        const max = timing.maxPercent;
        if (
          typeof min !== "number" ||
          typeof max !== "number" ||
          min <= 0 ||
          min > max ||
          max > 100
        ) {
          issue(
            issues,
            "violation.timing",
            "TEMPORAL_RATIO",
            "Temporal ratio must satisfy 0 < minimum <= maximum <= 100.",
          );
        }
        break;
      }
      default:
        issue(
          issues,
          "violation.timing.mode",
          "ENUM",
          "Violation timing mode is invalid.",
        );
    }
  }

  if (!isRecord(value.splits)) {
    issue(issues, "splits", "TYPE", "Dataset splits are required.");
  } else {
    const splitValues = [
      value.splits.train,
      value.splits.validation,
      value.splits.test,
    ];
    if (
      !splitValues.every(
        (entry) => typeof entry === "number" && entry >= 0 && entry <= 100,
      ) ||
      splitValues.reduce<number>((sum, entry) => sum + Number(entry), 0) !== 100
    ) {
      issue(
        issues,
        "splits",
        "SUM",
        "Train, validation, and test percentages must sum to 100.",
      );
    }
  }

  if (
    !isRecord(value.execution) ||
    !Number.isSafeInteger(value.execution.concurrency) ||
    Number(value.execution.concurrency) < 1
  ) {
    issue(
      issues,
      "execution.concurrency",
      "RANGE",
      "Concurrency must be an integer of at least 1.",
    );
  }
  if (
    !isRecord(value.output) ||
    typeof value.output.rootDirectory !== "string" ||
    value.output.rootDirectory.trim() === ""
  ) {
    issue(
      issues,
      "output.rootDirectory",
      "REQUIRED",
      "An output root directory is required.",
    );
  }

  if (
    !isRecord(value.annotations) ||
    !Array.isArray(value.annotations.selected)
  ) {
    issue(
      issues,
      "annotations.selected",
      "TYPE",
      "Annotation selection must be an array.",
    );
  } else {
    for (const selected of value.annotations.selected) {
      if (typeof selected !== "string" || !annotationIds.has(selected)) {
        issue(
          issues,
          "annotations.selected",
          "ANNOTATION_ID",
          `Unsupported annotation ID: ${String(selected)}.`,
        );
      }
    }
    if (
      new Set(value.annotations.selected).size !==
      value.annotations.selected.length
    ) {
      issue(
        issues,
        "annotations.selected",
        "DUPLICATE",
        "Annotation IDs must not be duplicated.",
      );
    }
    if (!value.annotations.selected.includes("VALIDITY" satisfies AnnotationId)) {
      issue(
        issues,
        "annotations.selected",
        "REQUIRED_ANNOTATION",
        "VALIDITY annotation is required.",
      );
    }
  }

  if (!isRecord(value.source)) {
    issue(issues, "source", "TYPE", "Experiment source is required.");
  } else if (value.source.type === "CUSTOM_SCRIPT") {
    if (
      typeof value.source.source !== "string" ||
      value.source.source.length === 0 ||
      typeof value.source.scriptId !== "string" ||
      value.source.scriptId.trim() === "" ||
      typeof value.source.scriptName !== "string" ||
      value.source.scriptName.trim() === "" ||
      typeof value.source.scriptSha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(value.source.scriptSha256)
    ) {
      issue(
        issues,
        "source",
        "CUSTOM_SCRIPT",
        "Custom scripts require source and a lowercase SHA-256 hash.",
      );
    }
  } else if (value.source.type === "BUILT_IN_TEMPLATE") {
    if (
      typeof value.source.templateId !== "string" ||
      value.source.templateId.trim() === "" ||
      typeof value.source.templateVersion !== "string" ||
      value.source.templateVersion.trim() === "" ||
      !isRecord(value.source.parameters)
    ) {
      issue(
        issues,
        "source",
        "BUILT_IN_TEMPLATE",
        "Built-in templates require an ID, version, and parameter object.",
      );
    }
  } else {
    issue(issues, "source.type", "ENUM", "Experiment source type is invalid.");
  }

  if (!isRecord(value.render)) {
    issue(issues, "render", "TYPE", "Render settings are required.");
  } else if (
    !["BLENDER_EEVEE_NEXT", "CYCLES"].includes(String(value.render.engine)) ||
    !Number.isSafeInteger(value.render.samples) ||
    Number(value.render.samples) < 1 ||
    value.render.codec !== "H264" ||
    typeof value.render.useGpu !== "boolean"
  ) {
    issue(
      issues,
      "render",
      "RENDER",
      "Render engine, positive sample count, H264 codec, and GPU preference are required.",
    );
  }
  if (
    !Array.isArray(value.exporters) ||
    value.exporters.length !== 1 ||
    value.exporters[0] !== "CANONICAL_JSON"
  ) {
    issue(
      issues,
      "exporters",
      "CANONICAL_REQUIRED",
      "Canonical JSON export is mandatory.",
    );
  }
  return issues;
}

export function isExperimentConfig(value: unknown): value is ExperimentConfig {
  return validateExperimentConfig(value).length === 0;
}

export function createDefaultExperiment(
  outputRootDirectory: string,
  experimentId = "experiment_000001",
): ExperimentConfig {
  return {
    schemaVersion: "1.0",
    experimentId,
    experimentName: "Untitled Physics Experiment",
    dataset: {
      name: "physynth_dataset",
      pairCount: 100,
      seed: 42,
      balance: { validPercent: 50, invalidPercent: 50 },
    },
    source: {
      type: "BUILT_IN_TEMPLATE",
      templateId: "contract_test",
      templateVersion: "1.0.0",
      parameters: {},
    },
    video: {
      totalFrames: 120,
      fps: 30,
      fpsPreset: 30,
      resolution: { preset: "720P", width: 1280, height: 720 },
    },
    violation: {
      majorCategory: "RIGID_BODY",
      subtype: "IMPOSSIBLE_COLLISION_RESPONSE",
      timing: { mode: "EXPLICIT_FRAMES", startFrame: 52, endFrame: 73 },
    },
    annotations: {
      selected: [
        "VALIDITY",
        "MAJOR_CATEGORY",
        "VIOLATION_SUBTYPE",
        "VIOLATION_START_FRAME",
        "VIOLATION_END_FRAME",
        "SAMPLE_SEED",
        "BLENDER_VERSION",
        "SCRIPT_HASH",
        "RENDER_SETTINGS",
      ],
    },
    splits: { train: 70, validation: 15, test: 15 },
    render: {
      engine: "BLENDER_EEVEE_NEXT",
      samples: 32,
      codec: "H264",
      useGpu: true,
    },
    execution: { concurrency: 1 },
    output: { rootDirectory: outputRootDirectory },
    exporters: ["CANONICAL_JSON"],
  };
}
