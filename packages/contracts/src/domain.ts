export const JOB_STATES = [
  "QUEUED",
  "PREPARING",
  "SIMULATING",
  "RENDERING_CORRECT",
  "RENDERING_INCORRECT",
  "EXTRACTING_FRAMES",
  "ANNOTATING",
  "EXPORTING",
  "VALIDATING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
] as const;

export type JobState = (typeof JOB_STATES)[number];
export type Variant = "correct" | "incorrect";
export type Validity = "VALID" | "INVALID";
export const MAJOR_CATEGORIES = [
  "RIGID_BODY",
  "LIGHTING_SHADOW",
  "TEMPORAL_CAUSAL",
] as const;
export type MajorCategory = (typeof MAJOR_CATEGORIES)[number];
export type BlenderCompatibility =
  | "SUPPORTED"
  | "UNTESTED_BUT_ALLOWED"
  | "UNSUPPORTED";

export interface BlenderVersion {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly raw: string;
}

export interface BlenderInstallation {
  readonly executablePath: string;
  readonly version: BlenderVersion;
  readonly compatibility: BlenderCompatibility;
  readonly source: "SAVED" | "PATH" | "STANDARD_LOCATION" | "MANUAL";
}

export interface PhysicsEvent {
  readonly eventId: string;
  readonly type: string;
  readonly frame: number;
  readonly participants: readonly string[];
}

export interface EventRelationship {
  readonly causeEvent: string;
  readonly effectEvent: string;
  readonly expectedOrder: "cause_before_effect";
  readonly observedOrder:
    | "cause_before_effect"
    | "effect_before_cause"
    | "effect_missing";
  readonly violated: boolean;
}

export interface FrameAnnotation {
  readonly frameId: number;
  readonly objects: readonly ObjectFrameState[];
}

export interface ObjectFrameState {
  readonly objectId: string;
  readonly transform?: {
    readonly location: readonly [number, number, number];
    readonly rotationQuaternion: readonly [number, number, number, number];
    readonly scale: readonly [number, number, number];
  };
  readonly boundingBox2d?: readonly [number, number, number, number];
  readonly visible?: boolean;
}

export interface CanonicalAnnotation {
  readonly schemaVersion: "1.0";
  readonly datasetId: string;
  readonly experimentId: string;
  readonly pairId: string;
  readonly sampleId: string;
  readonly variant: Variant;
  readonly labels: {
    readonly validity: Validity;
    readonly majorCategory: MajorCategory;
    readonly subtype: string;
  };
  readonly temporal: {
    readonly totalFrames: number;
    readonly fps: number;
    readonly violationStartFrame: number | null;
    readonly violationEndFrame: number | null;
    readonly causeFrame: number | null;
    readonly expectedEffectFrame: number | null;
    readonly observedEffectFrame: number | null;
  };
  readonly objects: readonly {
    readonly objectId: string;
    readonly objectClass: string;
  }[];
  readonly frames: readonly FrameAnnotation[];
  readonly events: readonly PhysicsEvent[];
  readonly relationships: readonly EventRelationship[];
  readonly render: Readonly<Record<string, unknown>>;
  readonly simulation: Readonly<Record<string, unknown>>;
  readonly reproducibility: {
    readonly datasetSeed: number;
    readonly pairSeed: number;
    readonly blenderVersion: string;
    readonly generatorVersion: string;
    readonly scriptSha256: string;
    readonly taxonomyVersion: string;
    readonly generatedAt: string;
  };
}

export interface ManifestRecord {
  readonly sampleId: string;
  readonly pairId: string;
  readonly variant: Variant;
  readonly video: string;
  readonly annotation: string;
  readonly split: "train" | "validation" | "test";
}
