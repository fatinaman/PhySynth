import type { AnnotationId, ExperimentConfig } from "./experiment.js";
import type { PhysicsTemplateId } from "./templates.js";

export type DatasetWorkerType =
  | "DATASET_CONTRACT_TEST"
  | "BLENDER_COLLISION";

export interface DatasetRunRequest {
  readonly experiment: ExperimentConfig;
  readonly workerType: DatasetWorkerType;
  readonly failPairIndex: number | null;
}

export type CollisionShape = "cube" | "sphere" | "cylinder";

export interface ScenarioObject {
  readonly object_id: string;
  readonly object_class: CollisionShape;
  readonly dimensions: readonly [number, number, number];
  readonly initial_location: readonly [number, number, number];
  readonly initial_rotation: readonly [number, number, number];
  readonly initial_velocity: readonly [number, number, number];
  readonly mass: number;
  readonly friction: number;
  readonly restitution: number;
  readonly color: readonly [number, number, number, number];
}

export interface ViolationScenario {
  readonly type: "EFFECT_BEFORE_COLLISION";
  readonly taxonomy_subtype: "EFFECT_BEFORE_CAUSE";
  readonly start_frame: number;
  readonly end_frame: number;
  readonly observed_effect_frame: number;
}

export interface PairScenarioConfig {
  readonly schema_version: "1.0";
  readonly generator_id: PhysicsTemplateId;
  readonly generator_version: "2.0.0";
  readonly pair_id: string;
  readonly pair_seed: number;
  readonly frame_count: number;
  readonly fps: number;
  readonly resolution: { readonly width: number; readonly height: number };
  readonly objects: readonly ScenarioObject[];
  readonly gravity: readonly [0, 0, number];
  readonly camera: {
    readonly location: readonly [number, number, number];
    readonly target: readonly [number, number, number];
    readonly lens_mm: number;
  };
  readonly light: {
    readonly location: readonly [number, number, number];
    readonly energy: number;
    readonly size: number;
  };
  readonly world: { readonly background_strength: number };
  readonly render: {
    readonly engine: "BLENDER_EEVEE_NEXT" | "CYCLES";
    readonly samples: number;
    readonly codec: "H264";
    readonly use_gpu: boolean;
  };
  readonly scene_kind: "TWO_BODY_COLLISION" | "PENDULUM_WRECKING_BALL" | "TOWER_STABILITY" | "NEWTONS_CRADLE" | "DOMINO_CHAIN_REACTION";
  readonly expected_collision_frame: number;
  readonly violation: ViolationScenario;
  readonly selected_annotations: readonly AnnotationId[];
}

export type PhysicsEventType =
  | "COLLISION"
  | "OBJECT_RESPONSE"
  | "MOTION_STARTED"
  | "CONTACT_STARTED"
  | "CONTACT_ENDED";

export interface TemporalPhysicsEvent {
  readonly event_id: string;
  readonly type: PhysicsEventType;
  readonly frame: number;
  readonly participants: readonly string[];
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface CausalRelationship {
  readonly relationship_id: string;
  readonly cause_event: string;
  readonly effect_event: string;
  readonly expected_order: "CAUSE_BEFORE_EFFECT";
  readonly observed_order: "CAUSE_BEFORE_EFFECT" | "EFFECT_BEFORE_CAUSE";
  readonly violated: boolean;
}
