import type { MajorCategory } from "./domain.js";

export const ANNOTATION_IDS = [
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
  "OBJECT_ANGULAR_VELOCITY",
  "OBJECT_MASS",
  "OBJECT_FRICTION",
  "OBJECT_RESTITUTION",
  "BOUNDING_BOXES_2D",
  "OBJECT_TRACKS",
  "SAMPLE_SEED",
  "BLENDER_VERSION",
  "SCRIPT_HASH",
  "SIMULATION_PARAMETERS",
  "RENDER_SETTINGS",
] as const;

export type AnnotationId = (typeof ANNOTATION_IDS)[number];

export const FUTURE_ANNOTATION_IDS = [
  "SEGMENTATION_MASKS",
  "DEPTH",
  "OPTICAL_FLOW",
  "SURFACE_NORMALS",
] as const;

export type FutureAnnotationId = (typeof FUTURE_ANNOTATION_IDS)[number];

export type ExperimentSource =
  | {
      readonly type: "CUSTOM_SCRIPT";
      readonly scriptId: string;
      readonly scriptName: string;
      readonly scriptSha256: string;
      readonly source: string;
    }
  | {
      readonly type: "BUILT_IN_TEMPLATE";
      readonly templateId: string;
      readonly templateVersion: string;
      readonly parameters: Readonly<Record<string, string | number | boolean>>;
    };

export type ResolutionConfig =
  | { readonly preset: "480P"; readonly width: 854; readonly height: 480 }
  | { readonly preset: "720P"; readonly width: 1280; readonly height: 720 }
  | { readonly preset: "1080P"; readonly width: 1920; readonly height: 1080 }
  | {
      readonly preset: "CUSTOM";
      readonly width: number;
      readonly height: number;
    };

export type ViolationTimingConfig =
  | {
      readonly mode: "EXPLICIT_FRAMES";
      readonly startFrame: number;
      readonly endFrame: number;
    }
  | {
      readonly mode: "RANDOM_RANGE";
      readonly startMin: number;
      readonly startMax: number;
      readonly durationMin: number;
      readonly durationMax: number;
    }
  | {
      readonly mode: "TEMPORAL_RATIO";
      readonly minPercent: number;
      readonly maxPercent: number;
    };

export interface ExperimentConfig {
  readonly schemaVersion: "1.0";
  readonly experimentId: string;
  readonly experimentName: string;
  readonly dataset: {
    readonly name: string;
    readonly pairCount: number;
    readonly seed: number;
    readonly balance: {
      readonly validPercent: number;
      readonly invalidPercent: number;
    };
  };
  readonly source: ExperimentSource;
  readonly video: {
    readonly totalFrames: number;
    readonly fps: number;
    readonly fpsPreset: 24 | 25 | 30 | "CUSTOM";
    readonly resolution: ResolutionConfig;
  };
  readonly violation: {
    readonly majorCategory: MajorCategory;
    readonly subtype: string;
    readonly timing: ViolationTimingConfig;
  };
  readonly annotations: {
    readonly selected: readonly AnnotationId[];
  };
  readonly splits: {
    readonly train: number;
    readonly validation: number;
    readonly test: number;
  };
  readonly render: {
    readonly engine: "BLENDER_EEVEE_NEXT" | "CYCLES";
    readonly samples: number;
    readonly codec: "H264";
    readonly useGpu: boolean;
  };
  readonly execution: {
    readonly concurrency: number;
  };
  readonly output: {
    readonly rootDirectory: string;
  };
  readonly exporters: readonly ["CANONICAL_JSON"];
}

export interface ValidationIssue {
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

export type ExperimentOperationErrorCode =
  | "EXPERIMENT_INVALID"
  | "EXPERIMENT_READ_FAILED"
  | "EXPERIMENT_WRITE_FAILED"
  | "EXPERIMENT_SCHEMA_UNSUPPORTED"
  | "OUTPUT_DIRECTORY_INVALID";

export type ExperimentOperationResult =
  | {
      readonly ok: true;
      readonly config: ExperimentConfig;
      readonly filePath: string | null;
    }
  | {
      readonly ok: false;
      readonly code: ExperimentOperationErrorCode;
      readonly message: string;
      readonly issues: readonly ValidationIssue[];
    };
