import { randomUUID } from "node:crypto";
import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { BrowserWindow } from "electron";
import type { DatasetContext } from "../../../../../packages/contracts/src/dataset.js";
import {
  type DatasetRun,
  type DatasetRunState,
  type DatasetTestRunRequest,
  type PairGenerationJob,
  type PairJobState,
} from "../../../../../packages/contracts/src/jobs.js";
import {
  isExperimentConfig,
  validateExperimentConfig,
} from "../../../../../packages/contracts/src/experiment-validation.js";
import {
  DESKTOP_IPC_CHANNELS,
} from "../../shared/desktop-api.js";
import { atomicWriteJson } from "../datasets/atomic-files.js";
import { DatasetManager } from "../datasets/dataset-manager.js";
import { pairId } from "../datasets/identifiers.js";
import { DatasetValidator } from "../datasets/validators.js";
import { assertPairTransition, assertRunTransition } from "./state-machine.js";
import { BlenderPairRunner } from "../generators/blender-pair-runner.js";
import { createPairScenario } from "../generators/collision-scenario.js";

interface DatasetRunManagerOptions {
  readonly datasetManager: DatasetManager;
  readonly windows: () => readonly BrowserWindow[];
  readonly blenderVersion: () => string;
  readonly blenderPairRunner?: BlenderPairRunner;
}

const pairProgress: Readonly<Record<PairJobState, number>> = {
  QUEUED: 0,
  PREPARING: 5,
  GENERATING_CORRECT: 15,
  GENERATING_INCORRECT: 30,
  EXTRACTING_FRAMES: 50,
  ANNOTATING: 70,
  VALIDATING: 82,
  PUBLISHING: 92,
  COMPLETED: 100,
  FAILED: 100,
  CANCELLED: 100,
};

export class DatasetRunManager {
  private run: DatasetRun | null = null;
  private cancellationRequested = false;
  private context: DatasetContext | null = null;

  public constructor(private readonly options: DatasetRunManagerOptions) {}

  public current(): DatasetRun | null {
    return this.run;
  }

  public start(value: unknown): DatasetRun {
    if (
      typeof value !== "object" ||
      value === null ||
      !("experiment" in value) ||
      !("failPairIndex" in value)
    ) {
      throw new Error("Dataset test run request is invalid.");
    }
    const request = value as DatasetTestRunRequest;
    if (
      this.run !== null &&
      ["PREPARING_DATASET", "RUNNING", "CANCELLING"].includes(this.run.state)
    ) {
      return this.run;
    }
    const issues = validateExperimentConfig(request.experiment);
    if (issues.length > 0 || !isExperimentConfig(request.experiment)) {
      throw new Error(
        `EXPERIMENT_INVALID: ${issues.map((entry) => entry.message).join("; ")}`,
      );
    }
    if (
      request.failPairIndex !== null &&
      (!Number.isSafeInteger(request.failPairIndex) ||
        request.failPairIndex < 1 ||
        request.failPairIndex > request.experiment.dataset.pairCount)
    ) {
      throw new Error("Failure pair index is outside the dataset.");
    }
    const now = new Date().toISOString();
    const runId = `dataset_run_${randomUUID()}`;
    const jobs = Array.from(
      { length: request.experiment.dataset.pairCount },
      (_, index): PairGenerationJob => ({
        jobId: `${runId}:${pairId(index + 1)}`,
        pairId: pairId(index + 1),
        pairIndex: index + 1,
        state: "QUEUED",
        progress: 0,
        error: null,
        updatedAt: now,
      }),
    );
    this.cancellationRequested = false;
    this.context = null;
    this.run = {
      runId,
      state: "IDLE",
      experiment: request.experiment,
      workerType: request.workerType ?? "DATASET_CONTRACT_TEST",
      datasetDirectory: null,
      jobs,
      currentPairId: null,
      completedCount: 0,
      failedCount: 0,
      cancelledCount: 0,
      overallProgress: 0,
      error: null,
      startedAt: now,
      finishedAt: null,
    };
    this.transitionRun("PREPARING_DATASET");
    queueMicrotask(() => void this.execute(request));
    return this.run;
  }

  public cancel(): DatasetRun | null {
    if (
      this.run === null ||
      !["PREPARING_DATASET", "RUNNING"].includes(this.run.state)
    ) {
      return this.run;
    }
    this.cancellationRequested = true;
    this.options.blenderPairRunner?.cancel();
    this.transitionRun("CANCELLING");
    this.run = {
      ...this.run,
      jobs: this.run.jobs.map((job) =>
        job.state === "QUEUED"
          ? {
              ...job,
              state: "CANCELLED",
              progress: 100,
              updatedAt: new Date().toISOString(),
            }
          : job,
      ),
    };
    this.recalculate();
    this.emit();
    return this.run;
  }

  private async execute(request: DatasetTestRunRequest): Promise<void> {
    if (this.run === null) return;
    try {
      this.context = await this.options.datasetManager.initialize(
        request.experiment,
        this.run.runId,
        request.workerType ?? "DATASET_CONTRACT_TEST",
      );
      this.run = {
        ...this.run,
        datasetDirectory: this.context.rootDirectory,
      };
      await mkdir(join(this.context.rootDirectory, "logs"), { recursive: true });
      if (this.cancellationRequested) {
        this.finishCancelled();
        return;
      }
      this.transitionRun("RUNNING");
      await this.persist();
      for (let index = 0; index < this.run.jobs.length; index += 1) {
        if (this.cancellationRequested) break;
        await this.executePair(index, request.failPairIndex === index + 1);
      }
      if (this.cancellationRequested) {
        this.finishCancelled();
      } else {
        const datasetValidation = await new DatasetValidator().validate(
          this.context.rootDirectory,
        );
        if (!datasetValidation.valid) {
          throw new Error(
            `Dataset validation failed: ${datasetValidation.issues
              .map((entry) => entry.message)
              .join("; ")}`,
          );
        }
      }
      if (this.cancellationRequested) {
        // Cancellation may be observed during final validation.
      } else if (this.run.failedCount > 0) {
        this.transitionRun("COMPLETED_WITH_FAILURES");
        this.finishTimestamp();
      } else {
        this.transitionRun("COMPLETED");
        this.finishTimestamp();
      }
      await this.persist();
    } catch (error) {
      if (this.run === null) return;
      if (this.cancellationRequested) {
        this.finishCancelled();
      } else {
        this.transitionRun("FAILED");
        this.run = {
          ...this.run,
          error: error instanceof Error ? error.message : "Dataset run failed.",
          finishedAt: new Date().toISOString(),
        };
        this.emit();
      }
      await this.persist();
    }
  }

  private async executePair(index: number, intentionallyInvalid: boolean): Promise<void> {
    if (this.run === null || this.context === null) return;
    this.run = { ...this.run, currentPairId: this.run.jobs[index]?.pairId ?? null };
    this.transitionPair(index, "PREPARING");
    try {
      const built =
        this.run.workerType === "BLENDER_COLLISION"
          ? await this.buildRealPair(index)
          : await this.options.datasetManager.buildDummyPair({
              context: this.context,
              runId: this.run.runId,
              pairIndex: index + 1,
              blenderVersion: this.options.blenderVersion(),
              intentionallyInvalid,
              cancelled: () => this.cancellationRequested,
              onPhase: (phase) => {
                const state: PairJobState =
                  phase === "CORRECT"
                    ? "GENERATING_CORRECT"
                    : phase === "INCORRECT"
                      ? "GENERATING_INCORRECT"
                      : phase === "FRAMES"
                        ? "EXTRACTING_FRAMES"
                        : "ANNOTATING";
                this.transitionPair(index, state);
              },
            });
      if (this.cancellationRequested) throw new Error("CANCELLED");
      this.transitionPair(index, "VALIDATING");
      const validation = await this.options.datasetManager.validateStagedPair(
        built.stagingDirectory,
        built.pair,
      );
      if (!validation.valid) {
        throw new Error(
          validation.issues.map((entry) => entry.message).join("; "),
        );
      }
      if (this.cancellationRequested) throw new Error("CANCELLED");
      this.transitionPair(index, "PUBLISHING");
      await this.options.datasetManager.publishPair(
        this.context,
        built.stagingDirectory,
        built.pair,
      );
      this.transitionPair(index, "COMPLETED");
    } catch (error) {
      if (this.cancellationRequested || (error instanceof Error && error.message === "CANCELLED")) {
        this.transitionPair(index, "CANCELLED");
      } else {
        this.transitionPair(
          index,
          "FAILED",
          error instanceof Error ? error.message : "Pair generation failed.",
        );
      }
    }
    this.run = { ...this.run, currentPairId: null };
    this.recalculate();
    await this.log({
      type: "PAIR_FINISHED",
      pairId: this.run.jobs[index]?.pairId,
      state: this.run.jobs[index]?.state,
    });
    const finishedJob = this.run.jobs[index];
    if (finishedJob !== undefined) {
      await atomicWriteJson(
        join(
          this.context.rootDirectory,
          "logs",
          `${finishedJob.pairId}.job.json`,
        ),
        finishedJob,
      );
    }
    await this.persist();
  }

  private async buildRealPair(index: number): Promise<{
    readonly stagingDirectory: string;
    readonly pair: import("../../../../../packages/contracts/src/dataset.js").PairMetadata;
  }> {
    if (
      this.run === null ||
      this.context === null ||
      this.options.blenderPairRunner === undefined
    ) {
      throw new Error("The Blender collision worker is not configured.");
    }
    const scenario = createPairScenario(this.run.experiment, index + 1);
    const built = await this.options.datasetManager.prepareRealPair({
      context: this.context,
      runId: this.run.runId,
      pairIndex: index + 1,
      scenario,
    });
    await this.options.blenderPairRunner.run({
      scenario,
      stagingDirectory: built.stagingDirectory,
      datasetId: this.context.datasetId,
      datasetSeed: this.run.experiment.dataset.seed,
      experimentId: this.run.experiment.experimentId,
      applicationVersion: this.context.metadata.application_version,
      split: built.pair.split,
      generatedAt: this.context.metadata.created_at,
      onProgress: ({ phase }) => {
        const current = this.run?.jobs[index]?.state;
        if (phase === "CORRECT" && current === "PREPARING") {
          this.transitionPair(index, "GENERATING_CORRECT");
        } else if (
          phase === "INCORRECT" &&
          current === "GENERATING_CORRECT"
        ) {
          this.transitionPair(index, "GENERATING_INCORRECT");
        }
      },
    });
    let state = this.run.jobs[index]?.state;
    if (state === "PREPARING") {
      this.transitionPair(index, "GENERATING_CORRECT");
      state = "GENERATING_CORRECT";
    }
    if (state === "GENERATING_CORRECT") {
      this.transitionPair(index, "GENERATING_INCORRECT");
    }
    this.transitionPair(index, "EXTRACTING_FRAMES");
    this.transitionPair(index, "ANNOTATING");
    return built;
  }

  private transitionPair(index: number, state: PairJobState, error: string | null = null): void {
    if (this.run === null) return;
    const current = this.run.jobs[index];
    if (current === undefined) throw new Error(`Missing pair job ${index}.`);
    assertPairTransition(current.state, state);
    const jobs = [...this.run.jobs];
    jobs[index] = {
      ...current,
      state,
      progress: pairProgress[state],
      error,
      updatedAt: new Date().toISOString(),
    };
    this.run = { ...this.run, jobs };
    this.recalculate();
    this.emit();
  }

  private transitionRun(state: DatasetRunState): void {
    if (this.run === null) return;
    assertRunTransition(this.run.state, state);
    this.run = { ...this.run, state };
    this.emit();
  }

  private recalculate(): void {
    if (this.run === null) return;
    const completedCount = this.run.jobs.filter((job) => job.state === "COMPLETED").length;
    const failedCount = this.run.jobs.filter((job) => job.state === "FAILED").length;
    const cancelledCount = this.run.jobs.filter((job) => job.state === "CANCELLED").length;
    const totalProgress = this.run.jobs.reduce((sum, job) => sum + job.progress, 0);
    this.run = {
      ...this.run,
      completedCount,
      failedCount,
      cancelledCount,
      overallProgress:
        this.run.jobs.length === 0
          ? 0
          : Math.round((totalProgress / this.run.jobs.length) * 100) / 100,
    };
  }

  private finishCancelled(): void {
    if (this.run === null) return;
    if (this.run.state !== "CANCELLING") this.transitionRun("CANCELLING");
    this.transitionRun("CANCELLED");
    this.finishTimestamp();
  }

  private finishTimestamp(): void {
    if (this.run === null) return;
    this.run = {
      ...this.run,
      currentPairId: null,
      finishedAt: new Date().toISOString(),
    };
    this.emit();
  }

  private emit(): void {
    if (this.run === null) return;
    for (const window of this.options.windows()) {
      if (!window.isDestroyed()) {
        window.webContents.send(
          DESKTOP_IPC_CHANNELS.datasetRunChanged,
          this.run,
        );
      }
    }
  }

  private async persist(): Promise<void> {
    if (this.run === null || this.context === null) return;
    await atomicWriteJson(
      join(this.context.rootDirectory, "logs", `${this.run.runId}.json`),
      this.run,
    );
  }

  private async log(event: unknown): Promise<void> {
    if (this.run === null || this.context === null) return;
    await appendFile(
      join(this.context.rootDirectory, "logs", `${this.run.runId}.jsonl`),
      `${JSON.stringify({ timestamp: new Date().toISOString(), ...(
        typeof event === "object" && event !== null ? event : { event }
      ) })}\n`,
      "utf8",
    );
  }
}
