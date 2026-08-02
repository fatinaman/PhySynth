import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultExperiment } from "../packages/contracts/src/experiment-validation.ts";
import type { ExperimentConfig } from "../packages/contracts/src/experiment.ts";
import { PHYSICS_TEMPLATES, type PhysicsTemplateId } from "../packages/contracts/src/templates.ts";
import {
  createPairScenario,
  scenarioBaseInvariant,
} from "../apps/desktop/src/main/generators/collision-scenario.ts";
import {
  isValidPixelBoundingBox,
  validateTemporalGraph,
} from "../apps/desktop/src/main/generators/generator-validation.ts";

function collisionExperiment(): ExperimentConfig {
  const base = createDefaultExperiment("C:\\datasets");
  return {
    ...base,
    source: {
      type: "BUILT_IN_TEMPLATE",
      templateId: "RANDOM_COLLISION",
      templateVersion: "1.0.0",
      parameters: {},
    },
    video: {
      ...base.video,
      totalFrames: 48,
      fps: 24,
      fpsPreset: 24,
      resolution: { preset: "CUSTOM", width: 320, height: 240 },
    },
    violation: {
      majorCategory: "TEMPORAL_CAUSAL",
      subtype: "EFFECT_BEFORE_CAUSE",
      timing: { mode: "TEMPORAL_RATIO", minPercent: 10, maxPercent: 15 },
    },
  };
}

test("same pair seed produces the same conservative collision scenario", () => {
  const config = collisionExperiment();
  const first = createPairScenario(config, 1);
  const second = createPairScenario(config, 1);
  assert.deepEqual(first, second);
  assert.equal(first.pair_id, "pair_000001");
  assert.equal(first.objects[0]!.object_id, "object_001");
  assert.equal(first.objects[1]!.object_id, "object_002");
  assert.ok(first.expected_collision_frame > first.violation.end_frame);
  assert.ok(["cube", "sphere", "cylinder"].includes(first.objects[0]!.object_class));
  assert.deepEqual(scenarioBaseInvariant(first), scenarioBaseInvariant(second));
});

test("physics template catalog produces distinct deterministic training distributions", () => {
  assert.equal(PHYSICS_TEMPLATES.length, 9);
  assert.equal(new Set(PHYSICS_TEMPLATES.map(({ id }) => id)).size, 9);
  const scenarioFor = (templateId: PhysicsTemplateId) => {
    const base = collisionExperiment();
    return createPairScenario({
      ...base,
      source: {
        type: "BUILT_IN_TEMPLATE",
        templateId,
        templateVersion: "1.0.0",
        parameters: {},
      },
    }, 1);
  };
  const elastic = scenarioFor("ELASTIC_COLLISION");
  const inelastic = scenarioFor("INELASTIC_COLLISION");
  const transfer = scenarioFor("MOMENTUM_TRANSFER");
  const headOn = scenarioFor("HEAD_ON_COLLISION");
  const pendulum = scenarioFor("PENDULUM_WRECKING_BALL");
  const tower = scenarioFor("TOWER_STABILITY");
  const cradle = scenarioFor("NEWTONS_CRADLE");
  const dominoes = scenarioFor("DOMINO_CHAIN_REACTION");
  assert.ok(elastic.objects.every(({ restitution }) => restitution >= 0.9));
  assert.ok(elastic.objects.every(({ object_class }) => object_class === "sphere"));
  assert.ok(inelastic.objects.every(({ restitution }) => restitution <= 0.12));
  assert.ok(transfer.objects[0]!.mass > transfer.objects[1]!.mass * 3);
  assert.ok(headOn.objects[0]!.initial_velocity[0] > 0);
  assert.ok(headOn.objects[1]!.initial_velocity[0] < 0);
  assert.equal(pendulum.scene_kind, "PENDULUM_WRECKING_BALL");
  assert.equal(pendulum.objects.length, 7);
  assert.equal(pendulum.objects[0]!.object_class, "sphere");
  assert.equal(tower.scene_kind, "TOWER_STABILITY");
  assert.equal(tower.objects.length, 8);
  assert.equal(cradle.scene_kind, "NEWTONS_CRADLE");
  assert.equal(cradle.objects.length, 5);
  assert.ok(cradle.objects.every(({ object_class }) => object_class === "sphere"));
  assert.equal(dominoes.scene_kind, "DOMINO_CHAIN_REACTION");
  assert.equal(dominoes.objects.length, 8);
  assert.deepEqual(
    dominoes.objects.map(({ object_id }) => object_id),
    Array.from({ length: 8 }, (_, index) => "object_" + String(index + 1).padStart(3, "0")),
  );
  for (const template of PHYSICS_TEMPLATES) {
    const scenario = scenarioFor(template.id);
    assert.equal(scenario.generator_id, template.id);
    assert.deepEqual(scenario, scenarioFor(template.id));
  }
});
test("different pair indices produce different deterministic scenarios", () => {
  const config = collisionExperiment();
  assert.notDeepEqual(createPairScenario(config, 1), createPairScenario(config, 2));
});

test("incompatible effect-before-collision windows are rejected", () => {
  const base = collisionExperiment();
  const incompatible: ExperimentConfig = {
    ...base,
    violation: {
      ...base.violation,
      timing: { mode: "EXPLICIT_FRAMES", startFrame: 35, endFrame: 44 },
    },
  };
  assert.throws(
    () => createPairScenario(incompatible, 1),
    /requires the selected violation window to end before cause/,
  );
});

test("CUSTOM_SCRIPT is explicitly unavailable for real annotated generation", () => {
  const base = collisionExperiment();
  const custom: ExperimentConfig = {
    ...base,
    source: {
      type: "CUSTOM_SCRIPT",
      scriptId: "script_test",
      scriptName: "test.py",
      source: "import bpy\n",
      scriptSha256: "a".repeat(64),
    },
  };
  assert.throws(() => createPairScenario(custom, 1), /CUSTOM_SCRIPT/);
});

test("temporal graphs validate event references and effect-before-cause", () => {
  const events = [
    {
      event_id: "event_collision_001",
      type: "COLLISION" as const,
      frame: 26,
      participants: ["object_001", "object_002"],
      metadata: {},
    },
    {
      event_id: "event_response_001",
      type: "OBJECT_RESPONSE" as const,
      frame: 18,
      participants: ["object_002"],
      metadata: {},
    },
  ];
  const relationship = {
    relationship_id: "relation_001",
    cause_event: "event_collision_001",
    effect_event: "event_response_001",
    expected_order: "CAUSE_BEFORE_EFFECT" as const,
    observed_order: "EFFECT_BEFORE_CAUSE" as const,
    violated: true,
  };
  assert.deepEqual(validateTemporalGraph(events, [relationship], 48), []);
  assert.ok(
    validateTemporalGraph(events, [{ ...relationship, effect_event: "missing" }], 48)
      .some((issue) => issue.includes("missing reference")),
  );
  assert.ok(
    validateTemporalGraph([{ ...events[0]!, frame: 49 }, events[1]!], [relationship], 48)
      .some((issue) => issue.includes("invalid frame")),
  );
});

test("pixel bounding-box contract is inclusive and clipped to image bounds", () => {
  assert.equal(
    isValidPixelBoundingBox(
      { x_min: 0, y_min: 0, x_max: 319, y_max: 239 },
      320,
      240,
    ),
    true,
  );
  assert.equal(
    isValidPixelBoundingBox(
      { x_min: 10, y_min: 10, x_max: 320, y_max: 20 },
      320,
      240,
    ),
    false,
  );
});
