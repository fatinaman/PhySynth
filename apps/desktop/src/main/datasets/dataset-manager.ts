import { createHash, randomUUID } from "node:crypto";
import {
  copyFile,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import type {
  DatasetContext,
  DatasetMetadata,
  DatasetSplit,
  PairMetadata,
  PublishedPair,
} from "../../../../../packages/contracts/src/dataset.js";
import type { ExperimentConfig } from "../../../../../packages/contracts/src/experiment.js";
import type {
  DatasetWorkerType,
  PairScenarioConfig,
} from "../../../../../packages/contracts/src/generator.js";
import type { ManifestRecord, Variant } from "../../../../../packages/contracts/src/domain.js";
import { atomicWriteFile, atomicWriteJson } from "./atomic-files.js";
import { buildCanonicalAnnotation } from "./canonical-annotation.js";
import {
  frameFileName,
  normalizeDatasetPath,
  pairId,
  sampleId,
} from "./identifiers.js";
import { derivePairSeed, stableDatasetId } from "./reproducibility.js";
import { splitForPair } from "./splitting.js";
import { loadTaxonomy, PairValidator } from "./validators.js";

const DUMMY_VIDEO = "PHYSYNTH_DUMMY_VIDEO_NOT_PLAYABLE\n";
const DUMMY_FRAME = new Uint8Array([0x50, 0x48, 0x59, 0x53, 0x59, 0x4e, 0x54, 0x48]);

function safeDatasetDirectoryName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "_")
    .replace(/^[_ .]+|[_ .]+$/g, "");
  if (slug === "") throw new Error("Dataset name does not produce a safe directory name.");
  return slug;
}

function scriptSource(config: ExperimentConfig): string {
  return config.source.type === "CUSTOM_SCRIPT"
    ? config.source.source
    : `# PhySynth M6 dummy artifact\n# Template: ${config.source.templateId}@${config.source.templateVersion}\n`;
}

function scriptHash(config: ExperimentConfig): string {
  return config.source.type === "CUSTOM_SCRIPT"
    ? config.source.scriptSha256
    : createHash("sha256").update(scriptSource(config), "utf8").digest("hex");
}

export class DatasetManager {
  public constructor(
    private readonly applicationVersion: string,
    private readonly taxonomySourcePath: string,
  ) {}

  public async initialize(
    experiment: ExperimentConfig,
    runId = `run_${randomUUID()}`,
    workerType: DatasetWorkerType = "DATASET_CONTRACT_TEST",
  ): Promise<DatasetContext> {
    const rootDirectory = join(
      experiment.output.rootDirectory,
      safeDatasetDirectoryName(experiment.dataset.name),
    );
    const createdAt = new Date().toISOString();
    const datasetId = stableDatasetId(
      experiment.experimentId,
      experiment.dataset.seed,
      createdAt,
    );
    const metadata: DatasetMetadata = {
      schema_version: "1.0",
      dataset_id: datasetId,
      dataset_name: experiment.dataset.name,
      created_at: createdAt,
      application_version: this.applicationVersion,
      taxonomy_version: "1.0.0",
      experiment: normalizeDatasetPath(
        "experiments",
        `${experiment.experimentId}.physynth.json`,
      ),
      requested_pair_count: experiment.dataset.pairCount,
      published_pair_count: 0,
      frame_convention: "ONE_BASED_INCLUSIVE",
      annotation_schema_version: "1.0",
      dummy_artifacts: workerType === "DATASET_CONTRACT_TEST",
    };

    await mkdir(rootDirectory, { recursive: false });
    for (const directory of [
      "samples",
      "splits",
      "experiments",
      "exports",
      "logs",
      join(".staging", runId),
    ]) {
      await mkdir(join(rootDirectory, directory), { recursive: true });
    }
    await copyFile(this.taxonomySourcePath, join(rootDirectory, "taxonomy.json"));
    await atomicWriteJson(join(rootDirectory, "dataset.json"), metadata);
    await atomicWriteJson(
      join(
        rootDirectory,
        "experiments",
        `${experiment.experimentId}.physynth.json`,
      ),
      experiment,
    );
    await atomicWriteFile(join(rootDirectory, "manifest.jsonl"), "");
    for (const split of ["train", "validation", "test"]) {
      await atomicWriteFile(join(rootDirectory, "splits", `${split}.txt`), "");
    }
    return { rootDirectory, datasetId, experiment, metadata };
  }

  public stagingRunDirectory(context: DatasetContext, runId: string): string {
    return join(context.rootDirectory, ".staging", runId);
  }

  public async buildDummyPair(options: {
    readonly context: DatasetContext;
    readonly runId: string;
    readonly pairIndex: number;
    readonly blenderVersion: string;
    readonly intentionallyInvalid?: boolean;
    readonly onPhase?: (phase: "CORRECT" | "INCORRECT" | "FRAMES" | "ANNOTATION") => void;
    readonly cancelled?: () => boolean;
  }): Promise<{ readonly stagingDirectory: string; readonly pair: PairMetadata }> {
    const { context, pairIndex } = options;
    const id = pairId(pairIndex);
    const split = splitForPair(
      id,
      context.experiment.dataset.seed,
      context.experiment.splits,
    );
    const pair: PairMetadata = {
      schema_version: "1.0",
      pair_id: id,
      correct_sample_id: sampleId(id, "correct"),
      incorrect_sample_id: sampleId(id, "incorrect"),
      base_seed: derivePairSeed(context.experiment.dataset.seed, pairIndex),
      split,
      expected_media: {
        total_frames: context.experiment.video.totalFrames,
        fps: context.experiment.video.fps,
        width: context.experiment.video.resolution.width,
        height: context.experiment.video.resolution.height,
      },
      dummy_artifacts: true,
    };
    const stagingDirectory = join(
      this.stagingRunDirectory(context, options.runId),
      id,
    );
    await mkdir(stagingDirectory, { recursive: true });
    await atomicWriteJson(join(stagingDirectory, "pair.json"), pair);
    await atomicWriteJson(join(stagingDirectory, "parameters.json"), {
      dummy_artifact: true,
      pair_seed: pair.base_seed,
      experiment_id: context.experiment.experimentId,
    });
    await writeFile(join(stagingDirectory, "script.py"), scriptSource(context.experiment), "utf8");
    const generatedAt = new Date().toISOString();
    for (const variant of ["correct", "incorrect"] as const) {
      if (options.cancelled?.() === true) throw new Error("CANCELLED");
      options.onPhase?.(variant === "correct" ? "CORRECT" : "INCORRECT");
      const variantDirectory = join(stagingDirectory, variant);
      await mkdir(join(variantDirectory, "frames"), { recursive: true });
      await writeFile(join(variantDirectory, "video.mp4"), DUMMY_VIDEO, "utf8");
    }
    options.onPhase?.("FRAMES");
    for (const variant of ["correct", "incorrect"] as const) {
      const framesDirectory = join(stagingDirectory, variant, "frames");
      for (let frame = 1; frame <= context.experiment.video.totalFrames; frame += 1) {
        if (options.cancelled?.() === true) throw new Error("CANCELLED");
        await writeFile(join(framesDirectory, frameFileName(frame)), DUMMY_FRAME);
      }
    }
    options.onPhase?.("ANNOTATION");
    for (const variant of ["correct", "incorrect"] as const) {
      if (!(options.intentionallyInvalid === true && variant === "incorrect")) {
        await atomicWriteJson(
          join(stagingDirectory, variant, "annotation.json"),
          buildCanonicalAnnotation({
            config: context.experiment,
            datasetId: context.datasetId,
            pairIndex,
            pair,
            variant,
            generatedAt,
            scriptSha256: scriptHash(context.experiment),
            blenderVersion: options.blenderVersion,
          }),
        );
      }
    }
    return { stagingDirectory, pair };
  }

  public async prepareRealPair(options: {
    readonly context: DatasetContext;
    readonly runId: string;
    readonly pairIndex: number;
    readonly scenario: PairScenarioConfig;
  }): Promise<{ readonly stagingDirectory: string; readonly pair: PairMetadata }> {
    const { context, pairIndex, scenario } = options;
    const id = pairId(pairIndex);
    if (scenario.pair_id !== id) {
      throw new Error("Scenario pair identity does not match the queue job.");
    }
    const split = splitForPair(
      id,
      context.experiment.dataset.seed,
      context.experiment.splits,
    );
    const pair: PairMetadata = {
      schema_version: "1.0",
      pair_id: id,
      correct_sample_id: sampleId(id, "correct"),
      incorrect_sample_id: sampleId(id, "incorrect"),
      base_seed: scenario.pair_seed,
      split,
      expected_media: {
        total_frames: scenario.frame_count,
        fps: scenario.fps,
        width: scenario.resolution.width,
        height: scenario.resolution.height,
      },
      dummy_artifacts: false,
    };
    const stagingDirectory = join(
      this.stagingRunDirectory(context, options.runId),
      id,
    );
    await mkdir(stagingDirectory, { recursive: true });
    await atomicWriteJson(join(stagingDirectory, "pair.json"), pair);
    return { stagingDirectory, pair };
  }

  public async validateStagedPair(
    stagingDirectory: string,
    pair: PairMetadata,
  ) {
    return new PairValidator().validate(
      stagingDirectory,
      pair.pair_id,
      await loadTaxonomy(this.taxonomySourcePath),
    );
  }

  public async publishPair(
    context: DatasetContext,
    stagingDirectory: string,
    pair: PairMetadata,
  ): Promise<PublishedPair> {
    const validation = await this.validateStagedPair(stagingDirectory, pair);
    if (!validation.valid) {
      throw new Error(
        `Pair validation failed: ${validation.issues.map((entry) => entry.message).join("; ")}`,
      );
    }
    const destination = join(context.rootDirectory, "samples", pair.pair_id);
    const manifestPath = join(context.rootDirectory, "manifest.jsonl");
    const splitPaths = {
      train: join(context.rootDirectory, "splits", "train.txt"),
      validation: join(context.rootDirectory, "splits", "validation.txt"),
      test: join(context.rootDirectory, "splits", "test.txt"),
    } satisfies Record<DatasetSplit, string>;
    const previousManifest = await readFile(manifestPath, "utf8");
    const previousSplits = {
      train: await readFile(splitPaths.train, "utf8"),
      validation: await readFile(splitPaths.validation, "utf8"),
      test: await readFile(splitPaths.test, "utf8"),
    };
    const records = (["correct", "incorrect"] as const).map(
      (variant): ManifestRecord => ({
        sampleId: sampleId(pair.pair_id, variant),
        pairId: pair.pair_id,
        variant,
        split: pair.split,
        video: normalizeDatasetPath(
          "samples",
          pair.pair_id,
          variant,
          "video.mp4",
        ),
        annotation: normalizeDatasetPath(
          "samples",
          pair.pair_id,
          variant,
          "annotation.json",
        ),
      }),
    ) as [ManifestRecord, ManifestRecord];
    await rename(stagingDirectory, destination);
    try {
      const manifestContent = `${previousManifest}${records.map((record) => JSON.stringify({
        sample_id: record.sampleId,
        pair_id: record.pairId,
        variant: record.variant,
        split: record.split,
        video: record.video,
        annotation: record.annotation,
      })).join("\n")}\n`;
      await atomicWriteFile(manifestPath, manifestContent);
      await atomicWriteFile(
        splitPaths[pair.split],
        `${previousSplits[pair.split]}${pair.pair_id}\n`,
      );
      const currentMetadata = JSON.parse(
        await readFile(join(context.rootDirectory, "dataset.json"), "utf8"),
      ) as DatasetMetadata;
      const published = currentMetadata.published_pair_count + 1;
      await atomicWriteJson(join(context.rootDirectory, "dataset.json"), {
        ...currentMetadata,
        published_pair_count: published,
      });
    } catch (error) {
      await rename(destination, stagingDirectory).catch(() => undefined);
      await atomicWriteFile(manifestPath, previousManifest).catch(() => undefined);
      for (const split of ["train", "validation", "test"] as const) {
        await atomicWriteFile(splitPaths[split], previousSplits[split]).catch(
          () => undefined,
        );
      }
      throw error;
    }
    return { pairId: pair.pair_id, split: pair.split, manifestRecords: records };
  }

  public async removeStagingRun(context: DatasetContext, runId: string): Promise<void> {
    await rm(this.stagingRunDirectory(context, runId), {
      recursive: true,
      force: true,
    });
  }
}
