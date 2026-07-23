import type { ManifestRecord } from "./domain.js";
import type { ExperimentConfig } from "./experiment.js";

export type DatasetSplit = "train" | "validation" | "test";

export interface DatasetMetadata {
  readonly schema_version: "1.0";
  readonly dataset_id: string;
  readonly dataset_name: string;
  readonly created_at: string;
  readonly application_version: string;
  readonly taxonomy_version: string;
  readonly experiment: string;
  readonly requested_pair_count: number;
  readonly published_pair_count: number;
  readonly frame_convention: "ONE_BASED_INCLUSIVE";
  readonly annotation_schema_version: "1.0";
  readonly dummy_artifacts: boolean;
}

export interface PairMetadata {
  readonly schema_version: "1.0";
  readonly pair_id: string;
  readonly correct_sample_id: string;
  readonly incorrect_sample_id: string;
  readonly base_seed: number;
  readonly split: DatasetSplit;
  readonly expected_media: {
    readonly total_frames: number;
    readonly fps: number;
    readonly width: number;
    readonly height: number;
  };
  readonly dummy_artifacts: boolean;
}

export interface DatasetContext {
  readonly rootDirectory: string;
  readonly datasetId: string;
  readonly experiment: ExperimentConfig;
  readonly metadata: DatasetMetadata;
}

export interface DatasetValidationIssue {
  readonly scope: "DATASET" | "PAIR" | "SAMPLE" | "ANNOTATION";
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

export interface DatasetValidationResult {
  readonly valid: boolean;
  readonly issues: readonly DatasetValidationIssue[];
}

export interface PublishedPair {
  readonly pairId: string;
  readonly split: DatasetSplit;
  readonly manifestRecords: readonly [ManifestRecord, ManifestRecord];
}
