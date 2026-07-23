import type { BlenderInstallation } from "../../../../packages/contracts/src/domain.js";
import type {
  ExperimentConfig,
  ExperimentOperationResult,
} from "../../../../packages/contracts/src/experiment.js";
import type {
  DatasetRun,
  DatasetTestRunRequest,
} from "../../../../packages/contracts/src/jobs.js";
import type {
  ScriptDocument,
  ScriptFileResult,
  ScriptHashResult,
  ScriptValidationRequest,
  ScriptValidationStatus,
} from "../../../../packages/contracts/src/script.js";

export const DESKTOP_IPC_CHANNELS = {
  getAppInfo: "app:get-info",
  getBlenderStatus: "blender:get-status",
  detectBlender: "blender:detect",
  locateBlender: "blender:locate",
  runRuntimeTest: "blender:runtime-test",
  cancelRuntimeTest: "blender:runtime-cancel",
  getRuntimeTestStatus: "blender:runtime-status",
  openRuntimeLogs: "blender:runtime-open-logs",
  runtimeTestChanged: "blender:runtime-changed",
  getDefaultExperiment: "experiment:get-default",
  saveExperiment: "experiment:save",
  loadExperiment: "experiment:load",
  chooseExperimentOutputDirectory: "experiment:choose-output",
  createDatasetContractTestRun: "dataset:create-contract-test-run",
  getDatasetRunStatus: "dataset:get-run-status",
  cancelDatasetRun: "dataset:cancel-run",
  openDatasetRunLogs: "dataset:open-run-logs",
  datasetRunChanged: "dataset:run-changed",
  getBuiltInScript: "script:get-built-in",
  hashScript: "script:hash",
  loadScript: "script:load",
  saveScript: "script:save",
  getScriptValidationStatus: "script:validation-status",
  validateScript: "script:validate",
  cancelScriptValidation: "script:validation-cancel",
  openScriptValidationLogs: "script:validation-open-logs",
  scriptValidationChanged: "script:validation-changed",
} as const;

export interface AppInfo {
  readonly name: string;
  readonly version: string;
  readonly platform: NodeJS.Platform;
}

export type BlenderDiscoveryState =
  | "NOT_CHECKED"
  | "DETECTING"
  | "FOUND"
  | "NOT_FOUND";

export interface BlenderStatus {
  readonly state: BlenderDiscoveryState;
  readonly installation: BlenderInstallation | null;
  readonly message: string;
}

export type RuntimeTestState =
  | "IDLE"
  | "PREPARING"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED";

export interface RuntimeTestStatus {
  readonly state: RuntimeTestState;
  readonly jobId: string | null;
  readonly progressMessage: string;
  readonly lastEvent: string | null;
  readonly error: string | null;
  readonly startedAt: string | null;
  readonly finishedAt: string | null;
}

export interface PhysSynthDesktopApi {
  getAppInfo(): Promise<AppInfo>;
  getBlenderStatus(): Promise<BlenderStatus>;
  detectBlender(): Promise<BlenderStatus>;
  locateBlender(): Promise<BlenderStatus>;
  getRuntimeTestStatus(): Promise<RuntimeTestStatus>;
  runRuntimeTest(): Promise<RuntimeTestStatus>;
  cancelRuntimeTest(): Promise<RuntimeTestStatus>;
  openRuntimeLogs(): Promise<boolean>;
  onRuntimeTestChanged(
    listener: (status: RuntimeTestStatus) => void,
  ): () => void;
  getDefaultExperiment(): Promise<ExperimentConfig>;
  saveExperiment(config: ExperimentConfig): Promise<ExperimentOperationResult>;
  loadExperiment(): Promise<ExperimentOperationResult>;
  chooseExperimentOutputDirectory(): Promise<string | null>;
  createDatasetContractTestRun(
    request: DatasetTestRunRequest,
  ): Promise<DatasetRun>;
  getDatasetRunStatus(): Promise<DatasetRun | null>;
  cancelDatasetRun(): Promise<DatasetRun | null>;
  openDatasetRunLogs(): Promise<boolean>;
  onDatasetRunChanged(listener: (run: DatasetRun) => void): () => void;
  getBuiltInScript(): Promise<ScriptFileResult>;
  hashScript(source: string): Promise<ScriptHashResult>;
  loadScript(): Promise<ScriptFileResult>;
  saveScript(source: string, suggestedName: string): Promise<ScriptFileResult>;
  getScriptValidationStatus(): Promise<ScriptValidationStatus>;
  validateScript(
    request: ScriptValidationRequest,
  ): Promise<ScriptValidationStatus>;
  cancelScriptValidation(): Promise<ScriptValidationStatus>;
  openScriptValidationLogs(): Promise<boolean>;
  onScriptValidationChanged(
    listener: (status: ScriptValidationStatus) => void,
  ): () => void;
}
