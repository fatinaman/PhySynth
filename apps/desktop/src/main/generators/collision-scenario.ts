import type {
  PairScenarioConfig,
  ScenarioObject,
} from "../../../../../packages/contracts/src/generator.js";
import type { ExperimentConfig } from "../../../../../packages/contracts/src/experiment.js";
import {
  isPhysicsTemplateId,
  type PhysicsTemplateId,
} from "../../../../../packages/contracts/src/templates.js";
import { pairId } from "../datasets/identifiers.js";
import { derivePairSeed } from "../datasets/reproducibility.js";

class SeededRandom {
  public constructor(private state: number) {}

  public next(): number {
    this.state = (Math.imul(this.state, 1_664_525) + 1_013_904_223) >>> 0;
    return this.state / 0x1_0000_0000;
  }

  public between(minimum: number, maximum: number): number {
    return minimum + this.next() * (maximum - minimum);
  }

  public pick<T>(values: readonly T[]): T {
    const value = values[Math.floor(this.next() * values.length)];
    if (value === undefined) throw new Error("Cannot select from an empty list.");
    return value;
  }
}

const round = (value: number): number =>
  Math.round(value * 1_000_000) / 1_000_000;

function violationWindow(
  config: ExperimentConfig,
  seed: number,
  causeFrame: number,
): readonly [number, number] {
  const timing = config.violation.timing;
  let start: number;
  let end: number;
  if (timing.mode === "EXPLICIT_FRAMES") {
    [start, end] = [timing.startFrame, timing.endFrame];
  } else if (timing.mode === "RANDOM_RANGE") {
    const startSpan = timing.startMax - timing.startMin + 1;
    const durationSpan = timing.durationMax - timing.durationMin + 1;
    start = timing.startMin + (seed % startSpan);
    const duration =
      timing.durationMin + (Math.floor(seed / 65_537) % durationSpan);
    end = start + duration - 1;
  } else {
    const ratio =
      timing.minPercent +
      (seed / 0xffff_ffff) * (timing.maxPercent - timing.minPercent);
    const duration = Math.max(
      1,
      Math.round((config.video.totalFrames * ratio) / 100),
    );
    start = Math.max(2, causeFrame - duration - 2);
    end = start + duration - 1;
  }
  if (start >= causeFrame || end >= causeFrame) {
    throw new Error(
      "EFFECT_BEFORE_CAUSE requires the selected violation window to end before cause frame " +
        causeFrame +
        ".",
    );
  }
  return [start, end];
}

type Range = readonly [number, number];
type CollisionTemplateId =
  | "RANDOM_COLLISION"
  | "ELASTIC_COLLISION"
  | "INELASTIC_COLLISION"
  | "MOMENTUM_TRANSFER"
  | "HEAD_ON_COLLISION";

const COLLISION_TEMPLATE_IDS = new Set<PhysicsTemplateId>([
  "RANDOM_COLLISION",
  "ELASTIC_COLLISION",
  "INELASTIC_COLLISION",
  "MOMENTUM_TRANSFER",
  "HEAD_ON_COLLISION",
]);

function isCollisionTemplateId(
  templateId: PhysicsTemplateId,
): templateId is CollisionTemplateId {
  return COLLISION_TEMPLATE_IDS.has(templateId);
}

interface CollisionProfile {
  readonly shapesA: readonly ScenarioObject["object_class"][];
  readonly shapesB: readonly ScenarioObject["object_class"][];
  readonly velocityA: Range;
  readonly velocityB: Range;
  readonly massA: Range;
  readonly massB: Range;
  readonly friction: Range;
  readonly restitution: Range;
}

const PROFILES: Readonly<Record<CollisionTemplateId, CollisionProfile>> = {
  RANDOM_COLLISION: {
    shapesA: ["cube", "sphere", "cylinder"],
    shapesB: ["cube", "sphere", "cylinder"],
    velocityA: [2.5, 3.15],
    velocityB: [0, 0],
    massA: [0.8, 1.6],
    massB: [0.8, 1.6],
    friction: [0.32, 0.58],
    restitution: [0.35, 0.62],
  },
  ELASTIC_COLLISION: {
    shapesA: ["sphere"],
    shapesB: ["sphere"],
    velocityA: [2.4, 3],
    velocityB: [0, 0],
    massA: [0.9, 1.1],
    massB: [0.9, 1.1],
    friction: [0.05, 0.15],
    restitution: [0.9, 0.98],
  },
  INELASTIC_COLLISION: {
    shapesA: ["cube", "cylinder"],
    shapesB: ["cube", "cylinder"],
    velocityA: [2.3, 2.9],
    velocityB: [0, 0],
    massA: [1, 1.6],
    massB: [1, 1.6],
    friction: [0.42, 0.65],
    restitution: [0.03, 0.12],
  },
  MOMENTUM_TRANSFER: {
    shapesA: ["sphere", "cylinder"],
    shapesB: ["cube", "sphere"],
    velocityA: [2.1, 2.7],
    velocityB: [0, 0],
    massA: [2.5, 3.8],
    massB: [0.45, 0.8],
    friction: [0.2, 0.4],
    restitution: [0.45, 0.65],
  },
  HEAD_ON_COLLISION: {
    shapesA: ["sphere", "cylinder"],
    shapesB: ["sphere", "cylinder"],
    velocityA: [1.8, 2.5],
    velocityB: [-1.3, -0.7],
    massA: [0.8, 1.5],
    massB: [0.8, 1.5],
    friction: [0.18, 0.38],
    restitution: [0.55, 0.8],
  },
};

const COLORS = [
  [0.08, 0.42, 0.9, 1],
  [0.95, 0.25, 0.08, 1],
  [0.18, 0.75, 0.42, 1],
  [0.82, 0.62, 0.1, 1],
  [0.62, 0.24, 0.82, 1],
  [0.08, 0.72, 0.78, 1],
  [0.9, 0.32, 0.58, 1],
  [0.48, 0.72, 0.16, 1],
] as const;

function ranged(random: SeededRandom, range: Range): number {
  return range[0] === range[1] ? range[0] : random.between(range[0], range[1]);
}

function objectId(index: number): string {
  return "object_" + String(index).padStart(3, "0");
}

function fixedObject(
  index: number,
  objectClass: ScenarioObject["object_class"],
  dimensions: ScenarioObject["dimensions"],
  location: ScenarioObject["initial_location"],
  velocity: ScenarioObject["initial_velocity"],
  mass: number,
  friction: number,
  restitution: number,
): ScenarioObject {
  return {
    object_id: objectId(index),
    object_class: objectClass,
    dimensions,
    initial_location: location,
    initial_rotation: [0, 0, 0],
    initial_velocity: velocity,
    mass: round(mass),
    friction: round(friction),
    restitution: round(restitution),
    color: COLORS[(index - 1) % COLORS.length] ?? COLORS[0],
  };
}

function collisionObject(
  random: SeededRandom,
  id: number,
  x: number,
  velocityX: number,
  shapes: readonly ScenarioObject["object_class"][],
  mass: Range,
  friction: Range,
  restitution: Range,
): ScenarioObject {
  const objectClass = random.pick(shapes);
  const size = round(random.between(0.72, 0.96));
  return {
    ...fixedObject(
      id,
      objectClass,
      [size, size, size],
      [round(x), 0, round(size / 2)],
      [round(velocityX), 0, 0],
      ranged(random, mass),
      ranged(random, friction),
      ranged(random, restitution),
    ),
    initial_rotation: [0, 0, round(random.between(-0.18, 0.18))],
  };
}

function collisionObjects(
  random: SeededRandom,
  profile: CollisionProfile,
  causeFrame: number,
  fps: number,
): readonly ScenarioObject[] {
  const velocityA = ranged(random, profile.velocityA);
  const velocityB = ranged(random, profile.velocityB);
  const travelSeconds = (causeFrame - 1) / fps;
  const objectBX = random.between(0.85, 1.15);
  const provisionalA = collisionObject(
    random,
    1,
    0,
    velocityA,
    profile.shapesA,
    profile.massA,
    profile.friction,
    profile.restitution,
  );
  const objectB = collisionObject(
    random,
    2,
    objectBX,
    velocityB,
    profile.shapesB,
    profile.massB,
    profile.friction,
    profile.restitution,
  );
  const objectAX =
    objectBX -
    provisionalA.dimensions[0] / 2 -
    objectB.dimensions[0] / 2 -
    (velocityA - velocityB) * travelSeconds;
  return [
    {
      ...provisionalA,
      initial_location: [
        round(objectAX),
        0,
        provisionalA.initial_location[2],
      ],
    },
    objectB,
  ];
}

function pendulumObjects(random: SeededRandom): readonly ScenarioObject[] {
  const objects: ScenarioObject[] = [
    fixedObject(1, "sphere", [0.9, 0.9, 0.9], [-3.1, 0, 3.1], [0, 0, 0], 5.5, 0.2, 0.35),
  ];
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 2; column += 1) {
      const index = 2 + row * 2 + column;
      objects.push(
        fixedObject(
          index,
          "cube",
          [0.62, 0.62, 0.62],
          [0.35 + column * 0.66, 0, 0.31 + row * 0.64],
          [0, 0, 0],
          random.between(0.65, 0.95),
          0.48,
          0.12,
        ),
      );
    }
  }
  return objects;
}

function towerObjects(random: SeededRandom): readonly ScenarioObject[] {
  const objects: ScenarioObject[] = [
    fixedObject(1, "sphere", [0.72, 0.72, 0.72], [-3.4, 0, 0.36], [2.8, 0, 0], 1.8, 0.25, 0.4),
  ];
  for (let level = 0; level < 7; level += 1) {
    objects.push(
      fixedObject(
        level + 2,
        "cube",
        level % 2 === 0 ? [1.15, 0.62, 0.38] : [0.62, 1.15, 0.38],
        [0.4, 0, 0.19 + level * 0.39],
        [0, 0, 0],
        random.between(0.55, 0.9),
        random.between(0.45, 0.62),
        0.08,
      ),
    );
  }
  return objects;
}

function cradleObjects(): readonly ScenarioObject[] {
  const restX = [-0.64, 0, 0.64, 1.28, 1.92];
  return restX.map((x, index) =>
    fixedObject(
      index + 1,
      "sphere",
      [0.64, 0.64, 0.64],
      index === 0 ? [-1.58, 0, 2.25] : [x, 0, 1.8],
      [0, 0, 0],
      1,
      0.04,
      0.98,
    ),
  );
}

function dominoObjects(): readonly ScenarioObject[] {
  return Array.from({ length: 8 }, (_, index) =>
    fixedObject(
      index + 1,
      "cube",
      [0.22, 0.64, 1.14],
      [-2.1 + index * 0.57, 0, 0.57],
      [0, 0, 0],
      0.45,
      0.58,
      0.08,
    ),
  );
}

function sceneObjects(
  templateId: Exclude<PhysicsTemplateId, CollisionTemplateId>,
  random: SeededRandom,
): readonly ScenarioObject[] {
  switch (templateId) {
    case "PENDULUM_WRECKING_BALL":
      return pendulumObjects(random);
    case "TOWER_STABILITY":
      return towerObjects(random);
    case "NEWTONS_CRADLE":
      return cradleObjects();
    case "DOMINO_CHAIN_REACTION":
      return dominoObjects();
  }
}

function sceneKind(
  templateId: PhysicsTemplateId,
): PairScenarioConfig["scene_kind"] {
  return isCollisionTemplateId(templateId)
    ? "TWO_BODY_COLLISION"
    : templateId;
}

export function createPairScenario(
  config: ExperimentConfig,
  pairIndex: number,
): PairScenarioConfig {
  if (
    config.source.type !== "BUILT_IN_TEMPLATE" ||
    !isPhysicsTemplateId(config.source.templateId)
  ) {
    throw new Error(
      "Real Blender generation requires a supported built-in physics template; CUSTOM_SCRIPT remains validation-only.",
    );
  }
  if (config.source.templateVersion !== "1.0.0") {
    throw new Error("The selected built-in physics template version is unsupported.");
  }
  if (
    config.violation.majorCategory !== "TEMPORAL_CAUSAL" ||
    config.violation.subtype !== "EFFECT_BEFORE_CAUSE"
  ) {
    throw new Error(
      "Built-in physics templates currently support TEMPORAL_CAUSAL / EFFECT_BEFORE_CAUSE.",
    );
  }

  const templateId = config.source.templateId;
  const seed = derivePairSeed(config.dataset.seed, pairIndex);
  const random = new SeededRandom(seed);
  const causeFrame = Math.max(
    10,
    Math.min(
      config.video.totalFrames - 8,
      Math.round(
        config.video.totalFrames *
          random.between(
            isCollisionTemplateId(templateId) ? 0.54 : 0.48,
            isCollisionTemplateId(templateId) ? 0.64 : 0.58,
          ),
      ),
    ),
  );
  const objects = isCollisionTemplateId(templateId)
    ? collisionObjects(random, PROFILES[templateId], causeFrame, config.video.fps)
    : sceneObjects(templateId, random);
  const [start, end] = violationWindow(config, seed, causeFrame);
  const multiObject = objects.length > 2;

  return {
    schema_version: "1.0",
    generator_id: templateId,
    generator_version: "2.0.0",
    scene_kind: sceneKind(templateId),
    pair_id: pairId(pairIndex),
    pair_seed: seed,
    frame_count: config.video.totalFrames,
    fps: config.video.fps,
    resolution: {
      width: config.video.resolution.width,
      height: config.video.resolution.height,
    },
    objects,
    gravity: [0, 0, -9.81],
    camera: {
      location: multiObject
        ? [round(random.between(6.8, 7.5)), -12, 6.5]
        : [round(random.between(6.8, 7.5)), -10.5, 6.2],
      target: multiObject ? [0, 0, 1.35] : [0, 0, 0.45],
      lens_mm: multiObject ? 55 : 52,
    },
    light: {
      location: [-3.8, -4.5, 7.5],
      energy: 1_050,
      size: 4,
    },
    world: { background_strength: 0.16 },
    render: {
      engine: config.render.engine,
      samples: config.render.samples,
      codec: "H264",
      use_gpu: config.render.useGpu,
    },
    expected_collision_frame: causeFrame,
    violation: {
      type: "EFFECT_BEFORE_COLLISION",
      taxonomy_subtype: "EFFECT_BEFORE_CAUSE",
      start_frame: start,
      end_frame: end,
      observed_effect_frame: start,
    },
    selected_annotations: config.annotations.selected,
  };
}

export function scenarioBaseInvariant(
  value: PairScenarioConfig,
): Readonly<Record<string, unknown>> {
  return {
    pair_seed: value.pair_seed,
    scene_kind: value.scene_kind,
    frame_count: value.frame_count,
    fps: value.fps,
    resolution: value.resolution,
    objects: value.objects,
    gravity: value.gravity,
    camera: value.camera,
    light: value.light,
    world: value.world,
    render: value.render,
  };
}