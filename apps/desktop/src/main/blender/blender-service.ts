import type { BrowserWindow, OpenDialogOptions } from "electron";
import { dialog } from "electron";
import type { BlenderInstallation } from "../../../../../packages/contracts/src/domain.js";
import type { BlenderStatus } from "../../shared/desktop-api.js";
import { SettingsRepository } from "../settings/settings-repository.js";
import { discoverBlender } from "./discovery.js";
import { compatibilityMessage } from "./version-policy.js";
import { verifyBlenderExecutable } from "./verifier.js";

export class BlenderService {
  private status: BlenderStatus = {
    state: "NOT_CHECKED",
    installation: null,
    message: "Blender detection has not run yet.",
  };

  private activeDetection: Promise<BlenderStatus> | null = null;

  public constructor(private readonly settings: SettingsRepository) {}

  public currentStatus(): BlenderStatus {
    return this.status;
  }

  public currentInstallation(): BlenderInstallation | null {
    return this.status.installation;
  }

  public detect(): Promise<BlenderStatus> {
    if (this.activeDetection !== null) return this.activeDetection;
    this.status = {
      state: "DETECTING",
      installation: null,
      message: "Searching for Blender…",
    };
    const detection = this.runDetection().finally(() => {
      this.activeDetection = null;
    });
    this.activeDetection = detection;
    return detection;
  }

  private async runDetection(): Promise<BlenderStatus> {
    const installation = await discoverBlender({
      savedPath: await this.settings.blenderExecutablePath(),
    });
    return this.acceptResult(installation);
  }

  public async locate(owner: BrowserWindow | null): Promise<BlenderStatus> {
    const options: OpenDialogOptions = {
      title: "Locate Blender",
      buttonLabel: "Use Blender",
      properties: ["openFile"],
      filters:
        process.platform === "win32"
          ? [{ name: "Blender executable", extensions: ["exe"] }]
          : [{ name: "Blender executable", extensions: ["*"] }],
    };
    const selection =
      owner === null
        ? await dialog.showOpenDialog(options)
        : await dialog.showOpenDialog(owner, options);
    const selectedPath = selection.filePaths[0];
    if (selection.canceled || selectedPath === undefined) {
      return this.status;
    }

    this.status = {
      state: "DETECTING",
      installation: null,
      message: "Verifying the selected Blender executable…",
    };
    const installation = await verifyBlenderExecutable(selectedPath, "MANUAL");
    if (installation !== null) {
      await this.settings.saveBlenderExecutablePath(selectedPath);
    }
    return this.acceptResult(
      installation,
      "The selected file is not a valid Blender executable.",
    );
  }

  private acceptResult(
    installation: BlenderInstallation | null,
    notFoundMessage = "Blender was not found. Locate it manually or retry detection.",
  ): BlenderStatus {
    this.status =
      installation === null
        ? {
            state: "NOT_FOUND",
            installation: null,
            message: notFoundMessage,
          }
        : {
            state: "FOUND",
            installation,
            message: compatibilityMessage(installation.compatibility),
          };
    return this.status;
  }
}
