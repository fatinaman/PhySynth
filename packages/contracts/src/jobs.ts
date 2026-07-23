import type { ExperimentConfig } from "./experiment.js";
import type { DatasetWorkerType } from "./generator.js";

export const PAIR_JOB_STATES = [
  "QUEUED",
  "PREPARING",
  "GENERATING_CORRECT",
  "GENERATING_INCORRECT",
  "EXTRACTING_FRAMES",
  "ANNOTATING",
  "VALIDATING",
  "PUBLISHING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
] as const;

export type PairJobState = (typeof PAIR_JOB_STATES)[number];

export const DATASET_RUN_STATES = [
  "IDLE",
  "PREPARING_DATASET",
  "RUNNING",
  "COMPLETED",
  "COMPLETED_WITH_FAILURES",
  "FAILED",
  "CANCELLING",
  "CANCELLED",
] as const;

export type DatasetRunState = (typeof DATASET_RUN_STATES)[number];

export interface PairGenerationJob {
  readonly jobId: string;
  readonly pairId: string;
  readonly pairIndex: number;
  readonly state: PairJobState;
  readonly progress: number;
  readonly error: string | null;
  readonly updatedAt: string;
}

export interface DatasetRun {
  readonly runId: string;
  readonly state: DatasetRunState;
  readonly experiment: ExperimentConfig;
  readonly workerType: DatasetWorkerType;
  readonly datasetDirectory: string | null;
  readonly jobs: readonly PairGenerationJob[];
  readonly currentPairId: string | null;
  readonly completedCount: number;
  readonly failedCount: number;
  readonly cancelledCount: number;
  readonly overallProgress: number;
  readonly error: string | null;
  readonly startedAt: string;
  readonly finishedAt: string | null;
}

export interface DatasetTestRunRequest {
  readonly experiment: ExperimentConfig;
  readonly workerType?: DatasetWorkerType;
  readonly failPairIndex: number | null;
}
