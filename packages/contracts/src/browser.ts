import type {
  DatasetMetadata,
  DatasetSplit,
  DatasetValidationResult,
  PairMetadata,
} from "./dataset.js";
import type { Variant } from "./domain.js";

export interface BrowserTemporalAnnotation {
  readonly total_frames: number;
  readonly fps: number;
  readonly violation_start_frame: number | null;
  readonly violation_end_frame: number | null;
  readonly cause_frame: number | null;
  readonly expected_effect_frame: number | null;
  readonly observed_effect_frame: number | null;
}

export interface BrowserPhysicsEvent {
  readonly event_id: string;
  readonly type: string;
  readonly frame: number;
  readonly participants: readonly string[];
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface BrowserCausalRelationship {
  readonly relationship_id: string;
  readonly cause_event: string;
  readonly effect_event: string;
  readonly expected_order: string;
  readonly observed_order: string;
  readonly violated: boolean;
}

export interface BrowserObjectMetadata {
  readonly object_id: string;
  readonly object_class?: string;
  readonly dimensions?: readonly number[];
  readonly mass?: number;
  readonly friction?: number;
  readonly restitution?: number;
}

export interface BrowserBoundingBox {
  readonly x_min: number;
  readonly y_min: number;
  readonly x_max: number;
  readonly y_max: number;
}

export interface BrowserFrameObject {
  readonly object_id: string;
  readonly transform?: {
    readonly coordinate_space?: string;
    readonly location?: readonly number[];
    readonly rotation_quaternion_wxyz?: readonly number[];
    readonly scale?: readonly number[];
  };
  readonly linear_velocity?: readonly number[];
  readonly angular_velocity?: readonly number[];
  readonly visible?: boolean;
  readonly bbox_2d?: BrowserBoundingBox | null;
}

export interface BrowserFrameAnnotation {
  readonly frame: number;
  readonly objects: readonly BrowserFrameObject[];
}

export interface BrowserCanonicalAnnotation {
  readonly schema_version: string;
  readonly pair_id: string;
  readonly sample_id: string;
  readonly variant: Variant;
  readonly labels: {
    readonly validity: "VALID" | "INVALID";
    readonly major_category: string;
    readonly subtype: string;
  };
  readonly temporal: BrowserTemporalAnnotation;
  readonly events: readonly BrowserPhysicsEvent[];
  readonly relationships: readonly BrowserCausalRelationship[];
  readonly objects: readonly BrowserObjectMetadata[];
  readonly frames: readonly BrowserFrameAnnotation[];
  readonly render: Readonly<Record<string, unknown>>;
  readonly simulation: Readonly<Record<string, unknown>>;
  readonly reproducibility: Readonly<Record<string, unknown>>;
}

export interface DatasetBrowserSummary {
  readonly dataset: DatasetMetadata;
  readonly experimentName: string;
  readonly totalPairs: number;
  readonly totalVideos: number;
  readonly splitCounts: Readonly<Record<DatasetSplit, number>>;
  readonly blenderVersions: readonly string[];
  readonly generatorVersions: readonly string[];
  readonly generatorIds: readonly string[];
  readonly resolution: { readonly width: number; readonly height: number } | null;
  readonly fps: number | null;
  readonly frameCount: number | null;
  readonly majorCategories: readonly string[];
  readonly violationSubtypes: readonly string[];
  readonly validation: DatasetValidationResult;
}

export interface PairBrowserSummary {
  readonly pairId: string;
  readonly split: DatasetSplit;
  readonly validityPairStatus: "VALID_INVALID_PAIR" | "UNKNOWN";
  readonly majorCategory: string;
  readonly violationSubtype: string;
  readonly violationStartFrame: number | null;
  readonly violationEndFrame: number | null;
  readonly causeFrame: number | null;
  readonly observedEffectFrame: number | null;
  readonly validationState: "VALID" | "INVALID" | "NOT_CHECKED";
}

export interface PairListQuery {
  readonly offset: number;
  readonly limit: number;
  readonly search: string;
  readonly split: DatasetSplit | "ALL";
  readonly majorCategory: string | null;
  readonly violationSubtype: string | null;
  readonly validationState: "ALL" | "VALID" | "INVALID";
}

export interface PairListResult {
  readonly items: readonly PairBrowserSummary[];
  readonly offset: number;
  readonly limit: number;
  readonly total: number;
}

export interface PairInspectionBundle {
  readonly pair: PairMetadata;
  readonly parameters: Readonly<Record<string, unknown>>;
  readonly correct: BrowserCanonicalAnnotation;
  readonly incorrect: BrowserCanonicalAnnotation;
  readonly validation: DatasetValidationResult;
  readonly resources: {
    readonly correctVideo: string;
    readonly incorrectVideo: string;
  };
}

export type DatasetOpenResult =
  | {
      readonly ok: true;
      readonly summary: DatasetBrowserSummary;
      readonly mediaToken: string;
    }
  | {
      readonly ok: false;
      readonly code: "CANCELLED" | "NOT_PHYSYNTH_DATASET" | "DATASET_READ_FAILED";
      readonly message: string;
    };

export interface DatasetBrowserResourceRequest {
  readonly token: string;
  readonly pairId: string;
  readonly variant: Variant;
  readonly kind: "VIDEO" | "FRAME";
  readonly frame?: number;
}

