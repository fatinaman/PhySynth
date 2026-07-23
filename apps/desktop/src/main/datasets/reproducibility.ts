import { createHash } from "node:crypto";

function firstUnsigned32Bits(input: string): number {
  return createHash("sha256").update(input, "utf8").digest().readUInt32BE(0);
}

export function derivePairSeed(datasetSeed: number, pairIndex: number): number {
  if (!Number.isSafeInteger(datasetSeed) || !Number.isSafeInteger(pairIndex) || pairIndex < 1) {
    throw new RangeError("Dataset seed and positive pair index must be integers.");
  }
  return firstUnsigned32Bits(`physynth:pair-seed:v1:${datasetSeed}:${pairIndex}`);
}

export function deterministicUnitInterval(input: string): number {
  return firstUnsigned32Bits(input) / 0x1_0000_0000;
}

export function stableDatasetId(
  experimentId: string,
  datasetSeed: number,
  createdAt: string,
): string {
  const suffix = createHash("sha256")
    .update(`physynth:dataset:v1:${experimentId}:${datasetSeed}:${createdAt}`)
    .digest("hex")
    .slice(0, 16);
  return `dataset_${suffix}`;
}
