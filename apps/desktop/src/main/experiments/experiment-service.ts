import { access, constants } from "node:fs/promises";
import { app, dialog, type BrowserWindow } from "electron";
import type {
  ExperimentConfig,
  ExperimentOperationResult,
} from "../../../../../packages/contracts/src/experiment.js";
import { createDefaultExperiment } from "../../../../../packages/contracts/src/experiment-validation.js";
import { isExperimentConfig } from "../../../../../packages/contracts/src/experiment-validation.js";
import {
  loadExperimentFile,
  saveExperimentFile,
  validateExperimentForPersistence,
} from "./experiment-storage.js";

export class ExperimentService {
  public defaultConfig(): ExperimentConfig {
    return createDefaultExperiment(
      app.getPath("documents"),
    );
  }

  public async save(
    owner: BrowserWindow | null,
    value: unknown,
  ): Promise<ExperimentOperationResult> {
    const issues = validateExperimentForPersistence(value);
    if (issues.length > 0 || !isExperimentConfig(value)) {
      return {
        ok: false,
        code: "EXPERIMENT_INVALID",
        message: "Fix experiment validation errors before saving.",
        issues,
      };
    }
    const config = value;
    const outputIssue = await this.validateOutput(config);
    if (outputIssue !== null) return outputIssue;
    const options = {
      title: "Save PhySynth Experiment",
      defaultPath: `${config.experimentId}.physynth.json`,
      buttonLabel: "Save Experiment",
      filters: [
        {
          name: "PhySynth Experiment",
          extensions: ["physynth.json", "json"],
        },
      ],
    };
    const result =
      owner === null
        ? await dialog.showSaveDialog(options)
        : await dialog.showSaveDialog(owner, options);
    if (result.canceled || result.filePath === undefined) {
      return { ok: true, config, filePath: null };
    }
    return saveExperimentFile(result.filePath, config);
  }

  public async load(
    owner: BrowserWindow | null,
  ): Promise<ExperimentOperationResult> {
    const options = {
      title: "Load PhySynth Experiment",
      buttonLabel: "Load Experiment",
      properties: ["openFile"] as const,
      filters: [
        {
          name: "PhySynth Experiment",
          extensions: ["physynth.json", "json"],
        },
      ],
    };
    const result =
      owner === null
        ? await dialog.showOpenDialog({
            ...options,
            properties: [...options.properties],
          })
        : await dialog.showOpenDialog(owner, {
            ...options,
            properties: [...options.properties],
          });
    const filePath = result.filePaths[0];
    if (result.canceled || filePath === undefined) {
      return {
        ok: false,
        code: "EXPERIMENT_READ_FAILED",
        message: "Experiment loading was cancelled.",
        issues: [],
      };
    }
    const loaded = await loadExperimentFile(filePath);
    if (!loaded.ok) return loaded;
    return (await this.validateOutput(loaded.config)) ?? loaded;
  }

  public async chooseOutputDirectory(
    owner: BrowserWindow | null,
  ): Promise<string | null> {
    const options = {
      title: "Choose Dataset Output Directory",
      buttonLabel: "Use This Directory",
      properties: ["openDirectory", "createDirectory"] as const,
    };
    const result =
      owner === null
        ? await dialog.showOpenDialog({
            ...options,
            properties: [...options.properties],
          })
        : await dialog.showOpenDialog(owner, {
            ...options,
            properties: [...options.properties],
          });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  }

  private async validateOutput(
    config: ExperimentConfig,
  ): Promise<ExperimentOperationResult | null> {
    try {
      await access(config.output.rootDirectory, constants.R_OK | constants.W_OK);
      return null;
    } catch {
      return {
        ok: false,
        code: "OUTPUT_DIRECTORY_INVALID",
        message: "The output directory does not exist or is not writable.",
        issues: [
          {
            path: "output.rootDirectory",
            code: "OUTPUT_DIRECTORY_INVALID",
            message: "Choose an existing writable output directory.",
          },
        ],
      };
    }
  }
}
