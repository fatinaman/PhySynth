import type {
  DatasetRunState,
  PairJobState,
} from "../../../../../packages/contracts/src/jobs.js";

const pairTransitions: Readonly<Record<PairJobState, readonly PairJobState[]>> = {
  QUEUED: ["PREPARING", "CANCELLED"],
  PREPARING: ["GENERATING_CORRECT", "FAILED", "CANCELLED"],
  GENERATING_CORRECT: ["GENERATING_INCORRECT", "FAILED", "CANCELLED"],
  GENERATING_INCORRECT: ["EXTRACTING_FRAMES", "FAILED", "CANCELLED"],
  EXTRACTING_FRAMES: ["ANNOTATING", "FAILED", "CANCELLED"],
  ANNOTATING: ["VALIDATING", "FAILED", "CANCELLED"],
  VALIDATING: ["PUBLISHING", "FAILED", "CANCELLED"],
  PUBLISHING: ["COMPLETED", "FAILED", "CANCELLED"],
  COMPLETED: [],
  FAILED: [],
  CANCELLED: [],
};

const runTransitions: Readonly<Record<DatasetRunState, readonly DatasetRunState[]>> = {
  IDLE: ["PREPARING_DATASET"],
  PREPARING_DATASET: ["RUNNING", "FAILED", "CANCELLING"],
  RUNNING: [
    "COMPLETED",
    "COMPLETED_WITH_FAILURES",
    "FAILED",
    "CANCELLING",
  ],
  CANCELLING: ["CANCELLED"],
  COMPLETED: [],
  COMPLETED_WITH_FAILURES: [],
  FAILED: [],
  CANCELLED: [],
};

export function assertPairTransition(
  from: PairJobState,
  to: PairJobState,
): void {
  if (!pairTransitions[from].includes(to)) {
    throw new Error(`Illegal pair job transition: ${from} -> ${to}`);
  }
}

export function assertRunTransition(
  from: DatasetRunState,
  to: DatasetRunState,
): void {
  if (!runTransitions[from].includes(to)) {
    throw new Error(`Illegal dataset run transition: ${from} -> ${to}`);
  }
}
