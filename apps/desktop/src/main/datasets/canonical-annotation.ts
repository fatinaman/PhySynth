import type {
  DatasetSplit,
  PairMetadata,
} from "../../../../../packages/contracts/src/dataset.js";
import type { ExperimentConfig } from "../../../../../packages/contracts/src/experiment.js";
import type { Variant } from "../../../../../packages/contracts/src/domain.js";
import { derivePairSeed } from "./reproducibility.js";

export interface PersistedCanonicalAnnotation {
  readonly schema_version: "1.0";
  readonly dataset_id: string;
  readonly experiment_id: string;
  readonly pair_id: string;
  readonly sample_id: string;
  readonly variant: Variant;
  readonly labels: {
    readonly validity: "VALID" | "INVALID";
    readonly major_category: ExperimentConfig["violation"]["majorCategory"];
    readonly subtype: string;
  };
  readonly temporal: {
    readonly total_frames: number;
    readonly fps: number;
    readonly violation_start_frame: number | null;
    readonly violation_end_frame: number | null;
    readonly cause_frame: number | null;
    readonly expected_effect_frame: number | null;
    readonly observed_effect_frame: number | null;
  };
  readonly events: readonly unknown[];
  readonly relationships: readonly unknown[];
  readonly objects: readonly unknown[];
  readonly frames: readonly unknown[];
  readonly render: {
    readonly width: number;
    readonly height: number;
    readonly engine: string;
    readonly samples: number;
    readonly use_gpu: boolean;
  };
  readonly simulation: {
    readonly dummy_artifact: boolean;
    readonly split: DatasetSplit;
  };
  readonly reproducibility: {
    readonly dataset_seed: number;
    readonly pair_seed: number;
    readonly blender_version: string;
    readonly generator_version: string;
    readonly script_sha256: string;
    readonly taxonomy_version: "1.0.0";
    readonly generated_at: string;
  };
}

function violationWindow(
  config: ExperimentConfig,
  pairSeed: number,
): readonly [number, number] {
  const timing = config.violation.timing;
  if (timing.mode === "EXPLICIT_FRAMES") {
    return [timing.startFrame, timing.endFrame];
  }
  if (timing.mode === "RANDOM_RANGE") {
    const startSpan = timing.startMax - timing.startMin + 1;
    const durationSpan = timing.durationMax - timing.durationMin + 1;
    const start = timing.startMin + (pairSeed % startSpan);
    const duration =
      timing.durationMin + (Math.floor(pairSeed / 65_537) % durationSpan);
    return [start, start + duration - 1];
  }
  const percentageSpan = timing.maxPercent - timing.minPercent;
  const percentage =
    timing.minPercent + (pairSeed / 0xffff_ffff) * percentageSpan;
  const duration = Math.max(
    1,
    Math.round((config.video.totalFrames * percentage) / 100),
  );
  const availableStarts = config.video.totalFrames - duration + 1;
  const start = 1 + (pairSeed % availableStarts);
  return [start, start + duration - 1];
}

export function buildCanonicalAnnotation(options: {
  readonly config: ExperimentConfig;
  readonly datasetId: string;
  readonly pairIndex: number;
  readonly pair: PairMetadata;
  readonly variant: Variant;
  readonly generatedAt: string;
  readonly scriptSha256: string;
  readonly blenderVersion: string;
}): PersistedCanonicalAnnotation {
  const { config, pair, variant } = options;
  const seed = derivePairSeed(config.dataset.seed, options.pairIndex);
  const [start, end] = violationWindow(config, seed);
  const invalid = variant === "incorrect";
  return {
    schema_version: "1.0",
    dataset_id: options.datasetId,
    experiment_id: config.experimentId,
    pair_id: pair.pair_id,
    sample_id:
      variant === "correct"
        ? pair.correct_sample_id
        : pair.incorrect_sample_id,
    variant,
    labels: {
      validity: invalid ? "INVALID" : "VALID",
      major_category: config.violation.majorCategory,
      subtype: config.violation.subtype,
    },
    temporal: {
      total_frames: config.video.totalFrames,
      fps: config.video.fps,
      violation_start_frame: invalid ? start : null,
      violation_end_frame: invalid ? end : null,
      cause_frame: null,
      expected_effect_frame: null,
      observed_effect_frame: null,
    },
    events: [],
    relationships: [],
    objects: [],
    frames: [],
    render: {
      width: config.video.resolution.width,
      height: config.video.resolution.height,
      engine: config.render.engine,
      samples: config.render.samples,
      use_gpu: config.render.useGpu,
    },
    simulation: { dummy_artifact: true, split: pair.split },
    reproducibility: {
      dataset_seed: config.dataset.seed,
      pair_seed: seed,
      blender_version: options.blenderVersion,
      generator_version: "m6-dummy-1.0",
      script_sha256: options.scriptSha256,
      taxonomy_version: "1.0.0",
      generated_at: options.generatedAt,
    },
  };
}
