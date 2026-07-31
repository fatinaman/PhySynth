import { contextBridge, ipcRenderer } from "electron";
import {
  DESKTOP_IPC_CHANNELS,
  type PhysSynthDesktopApi,
  type RuntimeTestStatus,
} from "../shared/desktop-api.js";
import type { ExperimentConfig } from "../../../../packages/contracts/src/experiment.js";
import type {
  DatasetRun,
  DatasetTestRunRequest,
} from "../../../../packages/contracts/src/jobs.js";
import type {
  ScriptValidationRequest,
  ScriptValidationStatus,
} from "../../../../packages/contracts/src/script.js";
import type { PairListQuery } from "../../../../packages/contracts/src/browser.js";
import type { Variant } from "../../../../packages/contracts/src/domain.js";

const api: PhysSynthDesktopApi = Object.freeze({
  getAppInfo: () => ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.getAppInfo),
  getBlenderStatus: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.getBlenderStatus),
  detectBlender: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.detectBlender),
  locateBlender: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.locateBlender),
  getRuntimeTestStatus: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.getRuntimeTestStatus),
  runRuntimeTest: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.runRuntimeTest),
  cancelRuntimeTest: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.cancelRuntimeTest),
  openRuntimeLogs: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.openRuntimeLogs),
  onRuntimeTestChanged: (listener: (status: RuntimeTestStatus) => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      status: Parameters<typeof listener>[0],
    ): void => listener(status);
    ipcRenderer.on(DESKTOP_IPC_CHANNELS.runtimeTestChanged, handler);
    return () => {
      ipcRenderer.removeListener(
        DESKTOP_IPC_CHANNELS.runtimeTestChanged,
        handler,
      );
    };
  },
  getDefaultExperiment: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.getDefaultExperiment),
  saveExperiment: (config: ExperimentConfig) =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.saveExperiment, config),
  loadExperiment: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.loadExperiment),
  chooseExperimentOutputDirectory: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.chooseExperimentOutputDirectory),
  createDatasetContractTestRun: (request: DatasetTestRunRequest) =>
    ipcRenderer.invoke(
      DESKTOP_IPC_CHANNELS.createDatasetContractTestRun,
      request,
    ),
  getDatasetRunStatus: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.getDatasetRunStatus),
  cancelDatasetRun: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.cancelDatasetRun),
  openDatasetRunLogs: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.openDatasetRunLogs),
  onDatasetRunChanged: (listener: (run: DatasetRun) => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      run: DatasetRun,
    ): void => listener(run);
    ipcRenderer.on(DESKTOP_IPC_CHANNELS.datasetRunChanged, handler);
    return () => {
      ipcRenderer.removeListener(DESKTOP_IPC_CHANNELS.datasetRunChanged, handler);
    };
  },
  getBuiltInScript: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.getBuiltInScript),
  hashScript: (source: string) =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.hashScript, source),
  loadScript: () => ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.loadScript),
  saveScript: (source: string, suggestedName: string) =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.saveScript, source, suggestedName),
  getScriptValidationStatus: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.getScriptValidationStatus),
  validateScript: (request: ScriptValidationRequest) =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.validateScript, request),
  cancelScriptValidation: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.cancelScriptValidation),
  openScriptValidationLogs: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.openScriptValidationLogs),
  onScriptValidationChanged: (
    listener: (status: ScriptValidationStatus) => void,
  ) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      status: ScriptValidationStatus,
    ): void => listener(status);
    ipcRenderer.on(DESKTOP_IPC_CHANNELS.scriptValidationChanged, handler);
    return () => {
      ipcRenderer.removeListener(
        DESKTOP_IPC_CHANNELS.scriptValidationChanged,
        handler,
      );
    };
  },
  openDatasetBrowser: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.openDatasetBrowser),
  getDatasetBrowserSummary: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.getDatasetBrowserSummary),
  listDatasetPairs: (query: PairListQuery) =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.listDatasetPairs, query),
  getDatasetPair: (pairId: string) =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.getDatasetPair, pairId),
  getDatasetFrameUrl: (
    pairId: string,
    variant: Variant,
    frame: number,
  ) =>
    ipcRenderer.invoke(
      DESKTOP_IPC_CHANNELS.getDatasetFrameUrl,
      pairId,
      variant,
      frame,
    ),
  validateBrowserDataset: () =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.validateBrowserDataset),
  validateBrowserPair: (pairId: string) =>
    ipcRenderer.invoke(DESKTOP_IPC_CHANNELS.validateBrowserPair, pairId),
});

contextBridge.exposeInMainWorld("physynth", api);
