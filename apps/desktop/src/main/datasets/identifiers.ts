import type { Variant } from "../../../../../packages/contracts/src/domain.js";

export function pairId(pairIndex: number): string {
  if (!Number.isSafeInteger(pairIndex) || pairIndex < 1) {
    throw new RangeError("Pair index must be a positive integer.");
  }
  return `pair_${String(pairIndex).padStart(6, "0")}`;
}

export function sampleId(id: string, variant: Variant): string {
  if (!/^pair_\d{6}$/.test(id)) {
    throw new Error(`Invalid pair ID: ${id}`);
  }
  return `${id}_${variant}`;
}

export function frameFileName(frame: number): string {
  if (!Number.isSafeInteger(frame) || frame < 1) {
    throw new RangeError("Frame number must be a positive integer.");
  }
  return `frame_${String(frame).padStart(6, "0")}.png`;
}

export function normalizeDatasetPath(...segments: readonly string[]): string {
  return segments
    .flatMap((segment) => segment.split(/[\\/]+/))
    .filter((segment) => segment !== "")
    .join("/");
}
