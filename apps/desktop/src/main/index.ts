import { join } from "node:path";
import { readFile, stat } from "node:fs/promises";
import { app, BrowserWindow, protocol, shell } from "electron";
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
import { DatasetBrowserService } from "./datasets/dataset-browser-service.js";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "physynth-media",
    privileges: {
      secure: true,
      standard: true,
      stream: true,
      supportFetchAPI: true,
    },
  },
]);

function isAllowedDevelopmentUrl(url: string): boolean {
  const developmentUrl = process.env.ELECTRON_RENDERER_URL;
  return developmentUrl !== undefined && url.startsWith(developmentUrl);
}

function createMainWindow(): BrowserWindow {
  const preloadPath = join(__dirname, "../preload/index.cjs");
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
  const applicationResources = app.isPackaged
    ? process.resourcesPath
    : app.getAppPath();
  const settings = new SettingsRepository(
    join(app.getPath("userData"), "physynth-settings.json"),
  );
  const blenderService = new BlenderService(settings);
  const runtimeTestRunner = new RuntimeTestRunner({
    jobsRoot: join(app.getPath("userData"), "temp", "jobs"),
    bootstrapPath: join(applicationResources, "blender", "runtime", "bootstrap.py"),
    windows: () => BrowserWindow.getAllWindows(),
  });
  const experimentService = new ExperimentService();
  const datasetManager = new DatasetManager(
    app.getVersion(),
    join(applicationResources, "taxonomy", "physics_taxonomy.json"),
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
      bootstrapPath: join(applicationResources, "blender", "runtime", "bootstrap.py"),
      generatorSourcePath: join(
        applicationResources,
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
    bootstrapPath: join(applicationResources, "blender", "runtime", "bootstrap.py"),
    windows: () => BrowserWindow.getAllWindows(),
    installation: () => blenderService.currentInstallation(),
  });
  const datasetBrowserService = new DatasetBrowserService();
  void protocol.handle("physynth-media", async (request) => {
    try {
      const resource = await datasetBrowserService.resolveProtocolUrl(request.url);
      const contents = await readFile(resource.path);
      const size = (await stat(resource.path)).size;
      const range = request.headers.get("range");
      if (range !== null) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(range);
        if (match === null) return new Response(null, { status: 416 });
        const start = Number(match[1]);
        const end =
          match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
        if (start < 0 || start > end || start >= size) {
          return new Response(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${size}` },
          });
        }
        return new Response(contents.subarray(start, end + 1), {
          status: 206,
          headers: {
            "Accept-Ranges": "bytes",
            "Content-Length": String(end - start + 1),
            "Content-Range": `bytes ${start}-${end}/${size}`,
            "Content-Type": resource.mimeType,
            "Cache-Control": "no-store",
          },
        });
      }
      return new Response(contents, {
        headers: {
          "Accept-Ranges": "bytes",
          "Content-Length": String(size),
          "Content-Type": resource.mimeType,
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return new Response("Dataset resource unavailable.", { status: 404 });
    }
  });
  registerIpcHandlers(
    blenderService,
    runtimeTestRunner,
    experimentService,
    datasetRunManager,
    scriptFileService,
    scriptValidationService,
    datasetBrowserService,
  );
  createMainWindow();
  void blenderService.detect();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("before-quit", () => {
  unregisterIpcHandlers();
  void protocol.unhandle("physynth-media");
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
