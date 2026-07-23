import type { ExperimentConfig } from "./experiment.js";

export const MAX_SCRIPT_SOURCE_BYTES = 1_048_576;

export interface ScriptDocument {
  readonly scriptId: string;
  readonly name: string;
  readonly source: string;
  readonly sha256: string;
  readonly origin: "BUILT_IN" | "LOCAL_FILE" | "EDITOR";
}

export type ScriptFileErrorCode =
  | "SCRIPT_TOO_LARGE"
  | "SCRIPT_READ_FAILED"
  | "SCRIPT_WRITE_FAILED"
  | "SCRIPT_INVALID";

export type ScriptFileResult =
  | {
      readonly ok: true;
      readonly document: ScriptDocument;
      readonly cancelled: boolean;
    }
  | {
      readonly ok: false;
      readonly code: ScriptFileErrorCode;
      readonly message: string;
    };

export type ScriptHashResult =
  | { readonly ok: true; readonly sha256: string; readonly byteLength: number }
  | {
      readonly ok: false;
      readonly code: "SCRIPT_TOO_LARGE" | "SCRIPT_INVALID";
      readonly message: string;
      readonly byteLength: number;
    };

export type ScriptValidationState =
  | "IDLE"
  | "PREPARING"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED";

export interface ScriptOutputLine {
  readonly stream: "STDOUT" | "STDERR" | "PROTOCOL";
  readonly line: string;
}

export interface ScriptValidationStatus {
  readonly state: ScriptValidationState;
  readonly jobId: string | null;
  readonly progressMessage: string;
  readonly lastEvent: string | null;
  readonly error: string | null;
  readonly recentOutput: readonly ScriptOutputLine[];
  readonly scriptSha256: string | null;
  readonly startedAt: string | null;
  readonly finishedAt: string | null;
}

export interface ScriptValidationRequest {
  readonly scriptId: string;
  readonly name: string;
  readonly source: string;
}

export function associateCustomScript(
  config: ExperimentConfig,
  document: ScriptDocument,
): ExperimentConfig {
  return {
    ...config,
    source: {
      type: "CUSTOM_SCRIPT",
      scriptId: document.scriptId,
      scriptName: document.name,
      scriptSha256: document.sha256,
      source: document.source,
    },
  };
}
