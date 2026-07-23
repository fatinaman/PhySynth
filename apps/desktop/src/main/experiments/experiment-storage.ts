import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import type {
  ExperimentConfig,
  ExperimentOperationResult,
  ValidationIssue,
} from "../../../../../packages/contracts/src/experiment.js";
import {
  isExperimentConfig,
  validateExperimentConfig,
} from "../../../../../packages/contracts/src/experiment-validation.js";

function customScriptHashIssue(config: ExperimentConfig): ValidationIssue | null {
  if (config.source.type !== "CUSTOM_SCRIPT") return null;
  const actual = createHash("sha256")
    .update(config.source.source, "utf8")
    .digest("hex");
  return actual === config.source.scriptSha256
    ? null
    : {
        path: "source.scriptSha256",
        code: "HASH_MISMATCH",
        message: "Custom script SHA-256 does not match the script source.",
      };
}

export function validateExperimentForPersistence(
  value: unknown,
): readonly ValidationIssue[] {
  const issues = [...validateExperimentConfig(value)];
  if (issues.length === 0 && isExperimentConfig(value)) {
    const hashIssue = customScriptHashIssue(value);
    if (hashIssue !== null) issues.push(hashIssue);
  }
  return issues;
}

export async function saveExperimentFile(
  filePath: string,
  config: ExperimentConfig,
): Promise<ExperimentOperationResult> {
  const issues = validateExperimentForPersistence(config);
  if (issues.length > 0) {
    return {
      ok: false,
      code: "EXPERIMENT_INVALID",
      message: "Experiment configuration is invalid.",
      issues,
    };
  }
  try {
    const temporaryPath = `${filePath}.tmp`;
    await writeFile(
      temporaryPath,
      `${JSON.stringify(config, null, 2)}\n`,
      "utf8",
    );
    await rename(temporaryPath, filePath);
    return { ok: true, config, filePath };
  } catch (error) {
    return {
      ok: false,
      code: "EXPERIMENT_WRITE_FAILED",
      message:
        error instanceof Error
          ? `Could not save experiment: ${error.message}`
          : "Could not save experiment.",
      issues: [],
    };
  }
}

export async function loadExperimentFile(
  filePath: string,
): Promise<ExperimentOperationResult> {
  try {
    const value: unknown = JSON.parse(await readFile(filePath, "utf8"));
    const issues = validateExperimentForPersistence(value);
    if (issues.length > 0 || !isExperimentConfig(value)) {
      const unsupported = issues.some(
        (entry) => entry.code === "SCHEMA_UNSUPPORTED",
      );
      return {
        ok: false,
        code: unsupported
          ? "EXPERIMENT_SCHEMA_UNSUPPORTED"
          : "EXPERIMENT_INVALID",
        message: unsupported
          ? "The experiment uses an unsupported schema version."
          : "The experiment file is invalid.",
        issues,
      };
    }
    return { ok: true, config: value, filePath };
  } catch (error) {
    return {
      ok: false,
      code: "EXPERIMENT_READ_FAILED",
      message:
        error instanceof Error
          ? `Could not load experiment: ${error.message}`
          : "Could not load experiment.",
      issues: [],
    };
  }
}
