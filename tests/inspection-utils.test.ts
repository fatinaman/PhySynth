import assert from "node:assert/strict";
import test from "node:test";
import {
  clampFrame,
  compareObjectState,
  frameFromTime,
  frameFromTimelinePercent,
  nextFrame,
  previousFrame,
  scaleBoundingBox,
  timelinePercent,
  timeForFrame,
} from "../apps/desktop/src/renderer/src/inspection-utils.js";

test("frame navigation remains in the canonical one-based range", () => {
  assert.equal(clampFrame(-30, 48), 1);
  assert.equal(clampFrame(99, 48), 48);
  assert.equal(previousFrame(1, 48), 1);
  assert.equal(nextFrame(48, 48), 48);
  assert.equal(nextFrame(12, 48), 13);
});

test("video time and frame conversion synchronize at the configured FPS", () => {
  assert.equal(frameFromTime(0, 24, 48), 1);
  assert.equal(frameFromTime(1, 24, 48), 25);
  assert.equal(frameFromTime(999, 24, 48), 48);
  assert.equal(timeForFrame(25, 24), 1);
});

test("timeline endpoints and marker selections are stable", () => {
  assert.equal(timelinePercent(1, 48), 0);
  assert.equal(timelinePercent(48, 48), 100);
  assert.equal(frameFromTimelinePercent(0, 48), 1);
  assert.equal(frameFromTimelinePercent(100, 48), 48);
  assert.equal(frameFromTimelinePercent(-10, 48), 1);
  assert.equal(frameFromTimelinePercent(110, 48), 48);
});

test("bounding boxes scale from persisted to displayed resolution", () => {
  assert.deepEqual(
    scaleBoundingBox(
      { x_min: 10, y_min: 20, x_max: 110, y_max: 120 },
      320,
      240,
      640,
      480,
    ),
    { x_min: 20, y_min: 40, x_max: 220, y_max: 240 },
  );
});

test("correct and incorrect object state exposes research-relevant differences", () => {
  const diff = compareObjectState(
    {
      object_id: "object_1",
      transform: {
        location: [1, 2, 3],
        rotation_quaternion_wxyz: [1, 0, 0, 0],
      },
      linear_velocity: [1, 0, 0],
      angular_velocity: [0, 0, 0],
      visible: true,
      bbox_2d: { x_min: 1, y_min: 2, x_max: 3, y_max: 4 },
    },
    {
      object_id: "object_1",
      transform: {
        location: [2, 2, 3],
        rotation_quaternion_wxyz: [1, 0, 0, 0],
      },
      linear_velocity: [0, 0, 0],
      angular_velocity: [0, 0, 0],
      visible: true,
      bbox_2d: { x_min: 1, y_min: 2, x_max: 3, y_max: 4 },
    },
  );
  assert.equal(diff.find((entry) => entry.field === "location")?.differs, true);
  assert.equal(diff.find((entry) => entry.field === "velocity")?.differs, true);
  assert.equal(diff.find((entry) => entry.field === "rotation")?.differs, false);
});
