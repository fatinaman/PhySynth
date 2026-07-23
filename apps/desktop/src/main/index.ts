import { join } from "node:path";
import { app, BrowserWindow, shell } from "electron";
import { BlenderService } from "./blender/blender-service.js";
import { RuntimeTestRunner } from "./blender/runtime-test-runner.js";
import { registerIpcHandlers, unregisterIpcHandlers } from "./ipc.js";
import { SettingsRepository } from "./settings/settings-repository.js";
import { ExperimentService } from "./experiments/experiment-service.js";
import { DatasetManager } from "./datasets/dataset-manager.js";
import { DatasetRunManager } from "./jobs/dataset-run-manager.js";
import { ScriptFileService } from "./scripts/script-file-service.js";
import { ScriptValidationService } from "./scripts/script-validation-service.js";
import { BlenderPairRunner } from "./generators/blender-pair-runner.js";
import { createWindowOptions } from "./window-options.js";

function isAllowedDevelopmentUrl(url: string): boolean {
  const developmentUrl = process.env.ELECTRON_RENDERER_URL;
  return developmentUrl !== undefined && url.startsWith(developmentUrl);
}

function createMainWindow(): BrowserWindow {
  const preloadPath = join(__dirname, "../preload/index.mjs");
  const window = new BrowserWindow(createWindowOptions(preloadPath));

  window.once("ready-to-show", () => window.show());

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  window.webContents.on("will-navigate", (event, url) => {
    const isPackagedPage = url.startsWith("file:");
    if (!isPackagedPage && !isAllowedDevelopmentUrl(url)) {
      event.preventDefault();
    }
  });

  const developmentUrl = process.env.ELECTRON_RENDERER_URL;
  if (developmentUrl !== undefined) {
    void window.loadURL(developmentUrl);
  } else {
    void window.loadFile(join(__dirname, "../renderer/index.html"));
  }

  return window;
}

app.whenReady().then(() => {
  const settings = new SettingsRepository(
    join(app.getPath("userData"), "physynth-settings.json"),
  );
  const blenderService = new BlenderService(settings);
  const runtimeTestRunner = new RuntimeTestRunner({
    jobsRoot: join(app.getPath("userData"), "temp", "jobs"),
    bootstrapPath: join(app.getAppPath(), "blender", "runtime", "bootstrap.py"),
    windows: () => BrowserWindow.getAllWindows(),
  });
  const experimentService = new ExperimentService();
  const datasetManager = new DatasetManager(
    app.getVersion(),
    join(app.getAppPath(), "taxonomy", "physics_taxonomy.json"),
  );
  const datasetRunManager = new DatasetRunManager({
    datasetManager,
    windows: () => BrowserWindow.getAllWindows(),
    blenderVersion: () => {
      const version = blenderService.currentInstallation()?.version;
      return version === undefined
        ? "NOT_USED_M7_DUMMY"
        : `Blender ${version.major}.${version.minor}.${version.patch}`;
    },
    blenderPairRunner: new BlenderPairRunner({
      bootstrapPath: join(app.getAppPath(), "blender", "runtime", "bootstrap.py"),
      generatorSourcePath: join(
        app.getAppPath(),
        "blender",
        "generators",
        "collision",
        "generator.py",
      ),
      installation: () => blenderService.currentInstallation(),
    }),
  });
  const scriptFileService = new ScriptFileService();
  const scriptValidationService = new ScriptValidationService({
    jobsRoot: join(app.getPath("userData"), "temp", "jobs"),
    bootstrapPath: join(app.getAppPath(), "blender", "runtime", "bootstrap.py"),
    windows: () => BrowserWindow.getAllWindows(),
    installation: () => blenderService.currentInstallation(),
  });
  registerIpcHandlers(
    blenderService,
    runtimeTestRunner,
    experimentService,
    datasetRunManager,
    scriptFileService,
    scriptValidationService,
  );
  createMainWindow();
  void blenderService.detect();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("before-quit", unregisterIpcHandlers);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
