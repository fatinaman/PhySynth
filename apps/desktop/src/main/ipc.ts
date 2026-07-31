import { join } from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  shell,
  type OpenDialogOptions,
} from "electron";
import { BlenderService } from "./blender/blender-service.js";
import { RuntimeTestRunner } from "./blender/runtime-test-runner.js";
import { ExperimentService } from "./experiments/experiment-service.js";
import { DatasetRunManager } from "./jobs/dataset-run-manager.js";
import { ScriptFileService } from "./scripts/script-file-service.js";
import { ScriptValidationService } from "./scripts/script-validation-service.js";
import { hashScriptSource } from "./scripts/script-utils.js";
import { DatasetBrowserService } from "./datasets/dataset-browser-service.js";
import {
  DESKTOP_IPC_CHANNELS,
  type AppInfo,
} from "../shared/desktop-api.js";

export function registerIpcHandlers(
  blenderService: BlenderService,
  runtimeTestRunner: RuntimeTestRunner,
  experimentService: ExperimentService,
  datasetRunManager: DatasetRunManager,
  scriptFileService: ScriptFileService,
  scriptValidationService: ScriptValidationService,
  datasetBrowserService: DatasetBrowserService,
): void {
  ipcMain.handle(DESKTOP_IPC_CHANNELS.getAppInfo, (): AppInfo => {
    return {
      name: "PhySynth",
      version: app.getVersion(),
      platform: process.platform,
    };
  });
  ipcMain.handle(DESKTOP_IPC_CHANNELS.getBlenderStatus, () =>
    blenderService.currentStatus(),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.detectBlender, () =>
    blenderService.detect(),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.locateBlender, () =>
    blenderService.locate(BrowserWindow.getFocusedWindow()),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.getRuntimeTestStatus, () =>
    runtimeTestRunner.currentStatus(),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.runRuntimeTest, () =>
    runtimeTestRunner.run(blenderService.currentInstallation()),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.cancelRuntimeTest, () =>
    runtimeTestRunner.cancel(),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.openRuntimeLogs, async () => {
    const directory = runtimeTestRunner.logsDirectory();
    if (directory === null) return false;
    return (await shell.openPath(directory)) === "";
  });
  ipcMain.handle(DESKTOP_IPC_CHANNELS.getDefaultExperiment, () =>
    experimentService.defaultConfig(),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.saveExperiment, (_event, config: unknown) =>
    experimentService.save(BrowserWindow.getFocusedWindow(), config),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.loadExperiment, () =>
    experimentService.load(BrowserWindow.getFocusedWindow()),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.chooseExperimentOutputDirectory, () =>
    experimentService.chooseOutputDirectory(BrowserWindow.getFocusedWindow()),
  );
  ipcMain.handle(
    DESKTOP_IPC_CHANNELS.createDatasetContractTestRun,
    (_event, request: unknown) => datasetRunManager.start(request),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.getDatasetRunStatus, () =>
    datasetRunManager.current(),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.cancelDatasetRun, () =>
    datasetRunManager.cancel(),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.openDatasetRunLogs, async () => {
    const directory = datasetRunManager.current()?.datasetDirectory;
    if (directory === null || directory === undefined) return false;
    return (await shell.openPath(join(directory, "logs"))) === "";
  });
  ipcMain.handle(DESKTOP_IPC_CHANNELS.getBuiltInScript, () =>
    scriptFileService.builtIn(),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.hashScript, (_event, source: unknown) =>
    hashScriptSource(source),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.loadScript, () =>
    scriptFileService.load(BrowserWindow.getFocusedWindow()),
  );
  ipcMain.handle(
    DESKTOP_IPC_CHANNELS.saveScript,
    (_event, source: unknown, suggestedName: unknown) =>
      scriptFileService.save(
        BrowserWindow.getFocusedWindow(),
        source,
        suggestedName,
      ),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.getScriptValidationStatus, () =>
    scriptValidationService.current(),
  );
  ipcMain.handle(
    DESKTOP_IPC_CHANNELS.validateScript,
    (_event, request: unknown) => scriptValidationService.validate(request),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.cancelScriptValidation, () =>
    scriptValidationService.cancel(),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.openScriptValidationLogs, async () => {
    const directory = scriptValidationService.logsDirectory();
    if (directory === null) return false;
    return (await shell.openPath(directory)) === "";
  });
  ipcMain.handle(DESKTOP_IPC_CHANNELS.openDatasetBrowser, async () => {
    const owner = BrowserWindow.getFocusedWindow();
    const options: OpenDialogOptions = {
      title: "Open PhySynth Dataset",
      buttonLabel: "Open Dataset",
      properties: ["openDirectory"],
    };
    const result =
      owner === null
        ? await dialog.showOpenDialog(options)
        : await dialog.showOpenDialog(owner, options);
    const root = result.filePaths[0];
    if (result.canceled || root === undefined) {
      return {
        ok: false,
        code: "CANCELLED",
        message: "Dataset selection was cancelled.",
      };
    }
    return datasetBrowserService.open(root);
  });
  ipcMain.handle(DESKTOP_IPC_CHANNELS.getDatasetBrowserSummary, () =>
    datasetBrowserService.currentSummary(),
  );
  ipcMain.handle(
    DESKTOP_IPC_CHANNELS.listDatasetPairs,
    (_event, query: unknown) => datasetBrowserService.listPairs(query),
  );
  ipcMain.handle(
    DESKTOP_IPC_CHANNELS.getDatasetPair,
    (_event, pairId: unknown) => datasetBrowserService.getPair(pairId),
  );
  ipcMain.handle(
    DESKTOP_IPC_CHANNELS.getDatasetFrameUrl,
    (_event, pairId: unknown, variant: unknown, frame: unknown) =>
      datasetBrowserService.frameUrl(pairId, variant, frame),
  );
  ipcMain.handle(DESKTOP_IPC_CHANNELS.validateBrowserDataset, () =>
    datasetBrowserService.validateOpenedDataset(),
  );
  ipcMain.handle(
    DESKTOP_IPC_CHANNELS.validateBrowserPair,
    (_event, pairId: unknown) => datasetBrowserService.validatePair(pairId),
  );
}

export function unregisterIpcHandlers(): void {
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.getAppInfo);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.getBlenderStatus);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.detectBlender);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.locateBlender);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.getRuntimeTestStatus);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.runRuntimeTest);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.cancelRuntimeTest);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.openRuntimeLogs);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.getDefaultExperiment);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.saveExperiment);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.loadExperiment);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.chooseExperimentOutputDirectory);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.createDatasetContractTestRun);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.getDatasetRunStatus);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.cancelDatasetRun);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.openDatasetRunLogs);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.getBuiltInScript);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.hashScript);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.loadScript);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.saveScript);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.getScriptValidationStatus);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.validateScript);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.cancelScriptValidation);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.openScriptValidationLogs);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.openDatasetBrowser);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.getDatasetBrowserSummary);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.listDatasetPairs);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.getDatasetPair);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.getDatasetFrameUrl);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.validateBrowserDataset);
  ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.validateBrowserPair);
}
