import type {
  BrowserBoundingBox,
  BrowserCanonicalAnnotation,
  BrowserFrameObject,
} from "../../../../../packages/contracts/src/browser.js";

export function clampFrame(frame: number, totalFrames: number): number {
  if (!Number.isFinite(frame) || totalFrames < 1) return 1;
  return Math.max(1, Math.min(totalFrames, Math.round(frame)));
}

export function previousFrame(frame: number, totalFrames: number): number {
  return clampFrame(frame - 1, totalFrames);
}

export function nextFrame(frame: number, totalFrames: number): number {
  return clampFrame(frame + 1, totalFrames);
}

export function frameFromTime(
  seconds: number,
  fps: number,
  totalFrames: number,
): number {
  return clampFrame(Math.floor(seconds * fps) + 1, totalFrames);
}

export function timeForFrame(frame: number, fps: number): number {
  return (Math.max(1, frame) - 1) / fps;
}

export function timelinePercent(frame: number, totalFrames: number): number {
  if (totalFrames <= 1) return 0;
  return ((clampFrame(frame, totalFrames) - 1) / (totalFrames - 1)) * 100;
}

export function frameFromTimelinePercent(
  percentage: number,
  totalFrames: number,
): number {
  return clampFrame(
    1 + (Math.max(0, Math.min(100, percentage)) / 100) * (totalFrames - 1),
    totalFrames,
  );
}

export function scaleBoundingBox(
  box: BrowserBoundingBox,
  sourceWidth: number,
  sourceHeight: number,
  displayWidth: number,
  displayHeight: number,
): BrowserBoundingBox {
  const xScale = displayWidth / sourceWidth;
  const yScale = displayHeight / sourceHeight;
  return {
    x_min: box.x_min * xScale,
    y_min: box.y_min * yScale,
    x_max: box.x_max * xScale,
    y_max: box.y_max * yScale,
  };
}

export function frameObject(
  annotation: BrowserCanonicalAnnotation,
  frame: number,
  objectId: string,
): BrowserFrameObject | null {
  return (
    annotation.frames
      .find((entry) => entry.frame === frame)
      ?.objects.find((entry) => entry.object_id === objectId) ?? null
  );
}

export interface ResearchStateDiff {
  readonly field:
    | "location"
    | "rotation"
    | "velocity"
    | "angularVelocity"
    | "bbox"
    | "visibility";
  readonly correct: unknown;
  readonly incorrect: unknown;
  readonly differs: boolean;
}

export function compareObjectState(
  correct: BrowserFrameObject | null,
  incorrect: BrowserFrameObject | null,
): readonly ResearchStateDiff[] {
  const values = [
    [
      "location",
      correct?.transform?.location,
      incorrect?.transform?.location,
    ],
    [
      "rotation",
      correct?.transform?.rotation_quaternion_wxyz,
      incorrect?.transform?.rotation_quaternion_wxyz,
    ],
    ["velocity", correct?.linear_velocity, incorrect?.linear_velocity],
    [
      "angularVelocity",
      correct?.angular_velocity,
      incorrect?.angular_velocity,
    ],
    ["bbox", correct?.bbox_2d, incorrect?.bbox_2d],
    ["visibility", correct?.visible, incorrect?.visible],
  ] as const;
  return values.map(([field, correctValue, incorrectValue]) => ({
    field,
    correct: correctValue,
    incorrect: incorrectValue,
    differs: JSON.stringify(correctValue) !== JSON.stringify(incorrectValue),
  }));
}

