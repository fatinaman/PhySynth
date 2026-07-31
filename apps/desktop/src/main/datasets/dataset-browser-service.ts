import { randomUUID } from "node:crypto";
import { access, readFile, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import type {
  BrowserCanonicalAnnotation,
  DatasetBrowserResourceRequest,
  DatasetBrowserSummary,
  DatasetOpenResult,
  PairBrowserSummary,
  PairInspectionBundle,
  PairListQuery,
  PairListResult,
} from "../../../../../packages/contracts/src/browser.js";
import type {
  DatasetMetadata,
  DatasetSplit,
  DatasetValidationResult,
  PairMetadata,
} from "../../../../../packages/contracts/src/dataset.js";
import type { ExperimentConfig } from "../../../../../packages/contracts/src/experiment.js";
import type { Variant } from "../../../../../packages/contracts/src/domain.js";
import { frameFileName } from "./identifiers.js";
import {
  DatasetValidator,
  loadTaxonomy,
  PairValidator,
} from "./validators.js";

interface ManifestLine {
  readonly pair_id: string;
  readonly variant: Variant;
  readonly split: DatasetSplit;
}

interface OpenedDataset {
  readonly root: string;
  readonly realRoot: string;
  readonly token: string;
  readonly metadata: DatasetMetadata;
  readonly experiment: ExperimentConfig;
  readonly pairIds: readonly string[];
  readonly splitByPair: ReadonlyMap<string, DatasetSplit>;
  readonly validation: DatasetValidationResult;
}

const PAIR_ID = /^pair_\d{6}$/;
const MAX_PAGE_SIZE = 100;
const CACHE_SIZE = 200;

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function json<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export class DatasetBrowserService {
  private opened: OpenedDataset | null = null;
  private summary: DatasetBrowserSummary | null = null;
  private readonly pairCache = new Map<string, PairBrowserSummary>();

  public async open(rootValue: unknown): Promise<DatasetOpenResult> {
    if (typeof rootValue !== "string" || rootValue.trim() === "") {
      return {
        ok: false,
        code: "NOT_PHYSYNTH_DATASET",
        message: "This folder is not a valid PhySynth dataset.",
      };
    }
    const root = resolve(rootValue);
    try {
      const required = ["dataset.json", "manifest.jsonl", "taxonomy.json", "samples"];
      if (
        !(await Promise.all(required.map((entry) => exists(join(root, entry))))).every(
          Boolean,
        )
      ) {
        return {
          ok: false,
          code: "NOT_PHYSYNTH_DATASET",
          message: "This folder is not a valid PhySynth dataset.",
        };
      }
      const metadata = await json<DatasetMetadata>(join(root, "dataset.json"));
      if (
        metadata.schema_version !== "1.0" ||
        typeof metadata.dataset_id !== "string" ||
        typeof metadata.experiment !== "string"
      ) {
        return {
          ok: false,
          code: "NOT_PHYSYNTH_DATASET",
          message: "Dataset metadata is missing or unsupported.",
        };
      }
      const experimentPath = await this.safeExistingPath(
        await realpath(root),
        root,
        metadata.experiment.split("/"),
      );
      const experiment = await json<ExperimentConfig>(experimentPath);
      const manifest = (await readFile(join(root, "manifest.jsonl"), "utf8"))
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => JSON.parse(line) as ManifestLine);
      const splitByPair = new Map<string, DatasetSplit>();
      for (const entry of manifest) {
        if (!PAIR_ID.test(entry.pair_id)) {
          throw new Error("Manifest contains an invalid pair ID.");
        }
        splitByPair.set(entry.pair_id, entry.split);
      }
      const pairIds = [...splitByPair.keys()].sort();
      const validation = await new DatasetValidator().validate(root);
      this.opened = {
        root,
        realRoot: await realpath(root),
        token: randomUUID(),
        metadata,
        experiment,
        pairIds,
        splitByPair,
        validation,
      };
      this.pairCache.clear();
      this.summary = await this.buildSummary();
      return {
        ok: true,
        summary: this.summary,
        mediaToken: this.opened.token,
      };
    } catch (error) {
      this.opened = null;
      this.summary = null;
      this.pairCache.clear();
      return {
        ok: false,
        code: "DATASET_READ_FAILED",
        message:
          error instanceof Error
            ? `Could not open dataset: ${error.message}`
            : "Could not open dataset.",
      };
    }
  }

  public currentSummary(): DatasetBrowserSummary | null {
    return this.summary;
  }

  public mediaToken(): string | null {
    return this.opened?.token ?? null;
  }

  public async listPairs(value: unknown): Promise<PairListResult> {
    const dataset = this.requireOpened();
    const query = this.parseQuery(value);
    const search = query.search.trim().toLowerCase();
    const items: PairBrowserSummary[] = [];
    let matched = 0;
    for (const pairId of dataset.pairIds) {
      if (search !== "" && !pairId.toLowerCase().includes(search)) continue;
      const split = dataset.splitByPair.get(pairId);
      if (split === undefined || (query.split !== "ALL" && split !== query.split)) {
        continue;
      }
      const summary = await this.pairSummary(pairId);
      if (
        (query.majorCategory !== null &&
          summary.majorCategory !== query.majorCategory) ||
        (query.violationSubtype !== null &&
          summary.violationSubtype !== query.violationSubtype) ||
        (query.validationState !== "ALL" &&
          summary.validationState !== query.validationState)
      ) {
        continue;
      }
      if (matched >= query.offset && items.length < query.limit) items.push(summary);
      matched += 1;
    }
    return {
      items,
      offset: query.offset,
      limit: query.limit,
      total: matched,
    };
  }

  public async getPair(value: unknown): Promise<PairInspectionBundle> {
    const pairId = this.requirePairId(value);
    const dataset = this.requireOpened();
    const directory = join(dataset.root, "samples", pairId);
    const [pair, parameters, correct, incorrect, taxonomy] = await Promise.all([
      json<PairMetadata>(join(directory, "pair.json")),
      json<Record<string, unknown>>(join(directory, "parameters.json")),
      json<BrowserCanonicalAnnotation>(
        join(directory, "correct", "annotation.json"),
      ),
      json<BrowserCanonicalAnnotation>(
        join(directory, "incorrect", "annotation.json"),
      ),
      loadTaxonomy(join(dataset.root, "taxonomy.json")),
    ]);
    const validation = await new PairValidator().validate(
      directory,
      pairId,
      taxonomy,
    );
    return {
      pair,
      parameters,
      correct,
      incorrect,
      validation,
      resources: {
        correctVideo: this.resourceUrl({
          token: dataset.token,
          pairId,
          variant: "correct",
          kind: "VIDEO",
        }),
        incorrectVideo: this.resourceUrl({
          token: dataset.token,
          pairId,
          variant: "incorrect",
          kind: "VIDEO",
        }),
      },
    };
  }

  public async validateOpenedDataset(): Promise<DatasetValidationResult> {
    const dataset = this.requireOpened();
    const validation = await new DatasetValidator().validate(dataset.root);
    this.opened = { ...dataset, validation };
    if (this.summary !== null) this.summary = { ...this.summary, validation };
    return validation;
  }

  public async validatePair(value: unknown): Promise<DatasetValidationResult> {
    const pairId = this.requirePairId(value);
    const dataset = this.requireOpened();
    return new PairValidator().validate(
      join(dataset.root, "samples", pairId),
      pairId,
      await loadTaxonomy(join(dataset.root, "taxonomy.json")),
    );
  }

  public frameUrl(
    pairIdValue: unknown,
    variantValue: unknown,
    frameValue: unknown,
  ): string {
    const dataset = this.requireOpened();
    const pairId = this.requirePairId(pairIdValue);
    const variant = this.requireVariant(variantValue);
    if (!Number.isSafeInteger(frameValue) || Number(frameValue) < 1) {
      throw new Error("Frame number is invalid.");
    }
    return this.resourceUrl({
      token: dataset.token,
      pairId,
      variant,
      kind: "FRAME",
      frame: Number(frameValue),
    });
  }

  public async resolveResource(
    value: unknown,
  ): Promise<{ readonly path: string; readonly mimeType: string }> {
    const dataset = this.requireOpened();
    if (!record(value)) throw new Error("Media request is invalid.");
    const request = value as unknown as DatasetBrowserResourceRequest;
    if (request.token !== dataset.token) throw new Error("Media token is invalid.");
    const pairId = this.requirePairId(request.pairId);
    const variant = this.requireVariant(request.variant);
    if (request.kind !== "VIDEO" && request.kind !== "FRAME") {
      throw new Error("Media resource kind is invalid.");
    }
    const segments =
      request.kind === "VIDEO"
        ? ["samples", pairId, variant, "video.mp4"]
        : [
            "samples",
            pairId,
            variant,
            "frames",
            frameFileName(this.requireFrame(request.frame)),
          ];
    const path = await this.safeExistingPath(
      dataset.realRoot,
      dataset.root,
      segments,
    );
    return {
      path,
      mimeType: request.kind === "VIDEO" ? "video/mp4" : "image/png",
    };
  }

  public async resolveProtocolUrl(
    rawUrl: string,
  ): Promise<{ readonly path: string; readonly mimeType: string }> {
    const url = new URL(rawUrl);
    if (url.protocol !== "physynth-media:") throw new Error("Invalid media scheme.");
    const frame = url.searchParams.get("frame");
    return this.resolveResource({
      token: url.searchParams.get("token"),
      pairId: url.searchParams.get("pair"),
      variant: url.searchParams.get("variant"),
      kind: url.searchParams.get("kind"),
      ...(frame === null ? {} : { frame: Number(frame) }),
    });
  }

  private async buildSummary(): Promise<DatasetBrowserSummary> {
    const dataset = this.requireOpened();
    const splitCounts = { train: 0, validation: 0, test: 0 };
    for (const split of dataset.splitByPair.values()) splitCounts[split] += 1;
    const first =
      dataset.pairIds[0] === undefined
        ? null
        : await this.getPair(dataset.pairIds[0]);
    const annotations = first === null ? [] : [first.correct, first.incorrect];
    const strings = (key: string): string[] => [
      ...new Set(
        annotations
          .map((annotation) => annotation.reproducibility[key])
          .filter((entry): entry is string => typeof entry === "string"),
      ),
    ];
    return {
      dataset: dataset.metadata,
      experimentName: dataset.experiment.experimentName,
      totalPairs: dataset.pairIds.length,
      totalVideos: dataset.pairIds.length * 2,
      splitCounts,
      blenderVersions: strings("blender_version"),
      generatorVersions: strings("generator_version"),
      generatorIds: strings("generator_id"),
      resolution:
        first === null
          ? null
          : {
              width: first.pair.expected_media.width,
              height: first.pair.expected_media.height,
            },
      fps: first?.pair.expected_media.fps ?? null,
      frameCount: first?.pair.expected_media.total_frames ?? null,
      majorCategories: [
        ...new Set(annotations.map((entry) => entry.labels.major_category)),
      ],
      violationSubtypes: [
        ...new Set(annotations.map((entry) => entry.labels.subtype)),
      ],
      validation: dataset.validation,
    };
  }

  private async pairSummary(pairId: string): Promise<PairBrowserSummary> {
    const cached = this.pairCache.get(pairId);
    if (cached !== undefined) return cached;
    const bundle = await this.getPair(pairId);
    const temporal = bundle.incorrect.temporal;
    const summary: PairBrowserSummary = {
      pairId,
      split: bundle.pair.split,
      validityPairStatus:
        bundle.correct.labels.validity === "VALID" &&
        bundle.incorrect.labels.validity === "INVALID"
          ? "VALID_INVALID_PAIR"
          : "UNKNOWN",
      majorCategory: bundle.incorrect.labels.major_category,
      violationSubtype: bundle.incorrect.labels.subtype,
      violationStartFrame: temporal.violation_start_frame,
      violationEndFrame: temporal.violation_end_frame,
      causeFrame: temporal.cause_frame,
      observedEffectFrame: temporal.observed_effect_frame,
      validationState: bundle.validation.valid ? "VALID" : "INVALID",
    };
    this.pairCache.set(pairId, summary);
    while (this.pairCache.size > CACHE_SIZE) {
      const oldest = this.pairCache.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.pairCache.delete(oldest);
    }
    return summary;
  }

  private parseQuery(value: unknown): PairListQuery {
    if (!record(value)) throw new Error("Pair list query is invalid.");
    const offset = value.offset;
    const limit = value.limit;
    const split = value.split;
    const validationState = value.validationState;
    if (
      !Number.isSafeInteger(offset) ||
      Number(offset) < 0 ||
      !Number.isSafeInteger(limit) ||
      Number(limit) < 1 ||
      Number(limit) > MAX_PAGE_SIZE ||
      !["ALL", "train", "validation", "test"].includes(String(split)) ||
      !["ALL", "VALID", "INVALID"].includes(String(validationState))
    ) {
      throw new Error("Pair list pagination or filters are invalid.");
    }
    return {
      offset: Number(offset),
      limit: Number(limit),
      search: typeof value.search === "string" ? value.search.slice(0, 64) : "",
      split: split as PairListQuery["split"],
      majorCategory:
        typeof value.majorCategory === "string" ? value.majorCategory : null,
      violationSubtype:
        typeof value.violationSubtype === "string"
          ? value.violationSubtype
          : null,
      validationState: validationState as PairListQuery["validationState"],
    };
  }

  private requireOpened(): OpenedDataset {
    if (this.opened === null) throw new Error("No dataset is currently open.");
    return this.opened;
  }

  private requirePairId(value: unknown): string {
    const dataset = this.requireOpened();
    if (
      typeof value !== "string" ||
      !PAIR_ID.test(value) ||
      !dataset.splitByPair.has(value)
    ) {
      throw new Error("Pair ID is invalid or is not part of the opened dataset.");
    }
    return value;
  }

  private requireVariant(value: unknown): Variant {
    if (value !== "correct" && value !== "incorrect") {
      throw new Error("Variant is invalid.");
    }
    return value;
  }

  private requireFrame(value: unknown): number {
    if (!Number.isSafeInteger(value) || Number(value) < 1) {
      throw new Error("Frame number is invalid.");
    }
    return Number(value);
  }

  private resourceUrl(request: DatasetBrowserResourceRequest): string {
    const parameters = new URLSearchParams({
      token: request.token,
      pair: request.pairId,
      variant: request.variant,
      kind: request.kind,
    });
    if (request.frame !== undefined) parameters.set("frame", String(request.frame));
    return `physynth-media://resource?${parameters.toString()}`;
  }

  private async safeExistingPath(
    realRoot: string,
    displayRoot: string,
    segments: readonly string[],
  ): Promise<string> {
    if (
      segments.length === 0 ||
      segments.some(
        (segment) =>
          segment === "" ||
          segment === "." ||
          segment === ".." ||
          segment.includes("/") ||
          segment.includes("\\") ||
          isAbsolute(segment),
      )
    ) {
      throw new Error("Dataset resource path is invalid.");
    }
    const candidate = resolve(displayRoot, ...segments);
    const canonical = await realpath(candidate);
    const relation = relative(realRoot, canonical);
    if (
      relation === "" ||
      relation === ".." ||
      relation.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) ||
      isAbsolute(relation)
    ) {
      throw new Error("Dataset resource escapes the opened dataset.");
    }
    return canonical;
  }
}

