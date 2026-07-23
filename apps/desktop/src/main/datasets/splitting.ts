import type { DatasetSplit } from "../../../../../packages/contracts/src/dataset.js";
import type { ExperimentConfig } from "../../../../../packages/contracts/src/experiment.js";
import { deterministicUnitInterval } from "./reproducibility.js";

export function splitForPair(
  id: string,
  datasetSeed: number,
  splits: ExperimentConfig["splits"],
): DatasetSplit {
  const value = deterministicUnitInterval(
    `physynth:split:v1:${datasetSeed}:${id}`,
  );
  const trainBoundary = splits.train / 100;
  const validationBoundary = trainBoundary + splits.validation / 100;
  return value < trainBoundary
    ? "train"
    : value < validationBoundary
      ? "validation"
      : "test";
}

export function assignPairSplits(
  pairIds: readonly string[],
  datasetSeed: number,
  splits: ExperimentConfig["splits"],
): Readonly<Record<string, DatasetSplit>> {
  return Object.fromEntries(
    pairIds.map((id) => [id, splitForPair(id, datasetSeed, splits)]),
  );
}
