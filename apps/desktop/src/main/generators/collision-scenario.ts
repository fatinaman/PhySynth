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

const round = (value: number): number => Math.round(value * 1_000_000) / 1_000_000;

function violationWindow(
  config: ExperimentConfig,
  seed: number,
  collisionFrame: number,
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
    const duration = timing.durationMin + (Math.floor(seed / 65_537) % durationSpan);
    end = start + duration - 1;
  } else {
    const ratio =
      timing.minPercent +
      (seed / 0xffff_ffff) * (timing.maxPercent - timing.minPercent);
    const duration = Math.max(1, Math.round((config.video.totalFrames * ratio) / 100));
    start = Math.max(1, collisionFrame - duration - 2);
    end = start + duration - 1;
  }
  if (start >= collisionFrame || end >= collisionFrame) {
    throw new Error(
      `EFFECT_BEFORE_COLLISION requires the selected violation window to end before collision frame ${collisionFrame}.`,
    );
  }
  return [start, end];
}

type Range = readonly [number, number];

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

const PROFILES: Readonly<Record<PhysicsTemplateId, CollisionProfile>> = {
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

function ranged(random: SeededRandom, range: Range): number {
  return range[0] === range[1] ? range[0] : random.between(range[0], range[1]);
}

function scenarioObject(
  random: SeededRandom,
  id: ScenarioObject["object_id"],
  x: number,
  velocityX: number,
  color: ScenarioObject["color"],
  shapes: readonly ScenarioObject["object_class"][],
  mass: Range,
  friction: Range,
  restitution: Range,
): ScenarioObject {
  const objectClass = random.pick(shapes);
  const size = round(random.between(0.72, 0.96));
  return {
    object_id: id,
    object_class: objectClass,
    dimensions: [size, size, size],
    initial_location: [round(x), 0, round(size / 2)],
    initial_rotation: [0, 0, round(random.between(-0.18, 0.18))],
    initial_velocity: [round(velocityX), 0, 0],
    mass: round(ranged(random, mass)),
    friction: round(ranged(random, friction)),
    restitution: round(ranged(random, restitution)),
    color,
  };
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
  const profile = PROFILES[templateId];
  const seed = derivePairSeed(config.dataset.seed, pairIndex);
  const random = new SeededRandom(seed);
  const velocityA = ranged(random, profile.velocityA);
  const velocityB = ranged(random, profile.velocityB);
  const collisionFrame = Math.max(
    8,
    Math.min(
      config.video.totalFrames - 8,
      Math.round(config.video.totalFrames * random.between(0.54, 0.64)),
    ),
  );
  const travelSeconds = (collisionFrame - 1) / config.video.fps;
  const objectBX = random.between(0.85, 1.15);
  const provisionalA = scenarioObject(
    random,
    "object_001",
    0,
    velocityA,
    [0.08, 0.42, 0.9, 1],
    profile.shapesA,
    profile.massA,
    profile.friction,
    profile.restitution,
  );
  const provisionalB = scenarioObject(
    random,
    "object_002",
    objectBX,
    velocityB,
    [0.95, 0.25, 0.08, 1],
    profile.shapesB,
    profile.massB,
    profile.friction,
    profile.restitution,
  );
  const relativeSpeed = velocityA - velocityB;
  const objectAX =
    objectBX -
    provisionalA.dimensions[0] / 2 -
    provisionalB.dimensions[0] / 2 -
    relativeSpeed * travelSeconds;
  const objectA: ScenarioObject = {
    ...provisionalA,
    initial_location: [round(objectAX), 0, provisionalA.initial_location[2]],
  };
  const [start, end] = violationWindow(config, seed, collisionFrame);
  return {
    schema_version: "1.0",
    generator_id: templateId,
    generator_version: "1.2.0",
    pair_id: pairId(pairIndex),
    pair_seed: seed,
    frame_count: config.video.totalFrames,
    fps: config.video.fps,
    resolution: {
      width: config.video.resolution.width,
      height: config.video.resolution.height,
    },
    objects: [objectA, provisionalB],
    gravity: [0, 0, -9.81],
    camera: {
      location: [round(random.between(6.8, 7.5)), -10.5, 6.2],
      target: [0, 0, 0.45],
      lens_mm: 52,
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
    expected_collision_frame: collisionFrame,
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
