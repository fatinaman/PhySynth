import type { Variant } from "./domain.js";

export const BLENDER_EVENT_PREFIX = "PHYSYNTH_EVENT ";
export const BLENDER_PROTOCOL_VERSION = "1.0";

interface BaseEvent {
  readonly protocol_version: typeof BLENDER_PROTOCOL_VERSION;
  readonly job_id: string;
}

export type BlenderEvent =
  | (BaseEvent & { readonly type: "RUNTIME_READY"; readonly blender_version: string })
  | (BaseEvent & { readonly type: "SIMULATION_STARTED" })
  | (BaseEvent & {
      readonly type: "SCENARIO_READY";
      readonly collision_frame: number;
    })
  | (BaseEvent & { readonly type: "VARIANT_STARTED"; readonly variant: Variant })
  | (BaseEvent & {
      readonly type: "FRAME_PROGRESS";
      readonly frame: number;
      readonly total: number;
    })
  | (BaseEvent & { readonly type: "VARIANT_COMPLETE"; readonly variant: Variant })
  | (BaseEvent & { readonly type: "ANNOTATION_COMPLETE"; readonly variant: Variant })
  | (BaseEvent & { readonly type: "PAIR_VALIDATION_READY" })
  | (BaseEvent & { readonly type: "VALIDATION_COMPLETE" })
  | (BaseEvent & { readonly type: "WARNING"; readonly message: string })
  | (BaseEvent & {
      readonly type: "ERROR";
      readonly message: string;
      readonly details?: string;
    });

export interface BlenderJobEnvelope {
  readonly protocol_version: typeof BLENDER_PROTOCOL_VERSION;
  readonly job_id: string;
  readonly pair_id: string;
  readonly operation:
    | "VERIFY_RUNTIME"
    | "VALIDATE_SCRIPT"
    | "GENERATE_PAIR";
  readonly script_path: string;
  readonly staging_directory: string;
  readonly dataset_seed: number;
  readonly pair_seed: number;
  readonly experiment_config: Readonly<Record<string, unknown>>;
}
