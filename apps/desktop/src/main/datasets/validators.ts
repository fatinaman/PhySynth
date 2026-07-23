import { access, readFile, readdir } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import type {
  DatasetValidationIssue,
  DatasetValidationResult,
  PairMetadata,
} from "../../../../../packages/contracts/src/dataset.js";
import type { ManifestRecord, Variant } from "../../../../../packages/contracts/src/domain.js";
import type { PersistedCanonicalAnnotation } from "./canonical-annotation.js";
import { frameFileName, sampleId } from "./identifiers.js";
import { RealPairValidator } from "./real-pair-validation.js";

interface Taxonomy {
  readonly categories: readonly {
    readonly id: string;
    readonly subtypes: readonly { readonly id: string }[];
  }[];
}

const exists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

const loadJson = async <T>(path: string): Promise<T | null> => {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return null;
  }
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function add(
  issues: DatasetValidationIssue[],
  scope: DatasetValidationIssue["scope"],
  path: string,
  code: string,
  message: string,
): void {
  issues.push({ scope, path, code, message });
}

export class AnnotationValidator {
  public validate(
    value: unknown,
    expected: {
      readonly pairId: string;
      readonly sampleId: string;
      readonly variant: Variant;
      readonly totalFrames: number;
      readonly fps: number;
      readonly width: number;
      readonly height: number;
      readonly pairSeed: number;
    },
    taxonomy: Taxonomy,
    path = "annotation.json",
  ): DatasetValidationResult {
    const issues: DatasetValidationIssue[] = [];
    if (
      !isRecord(value) ||
      value.schema_version !== "1.0" ||
      !isRecord(value.labels) ||
      !isRecord(value.temporal) ||
      !isRecord(value.render) ||
      !isRecord(value.simulation) ||
      !isRecord(value.reproducibility) ||
      !Array.isArray(value.events) ||
      !Array.isArray(value.relationships) ||
      !Array.isArray(value.objects) ||
      !Array.isArray(value.frames)
    ) {
      add(issues, "ANNOTATION", path, "SCHEMA", "Canonical annotation is missing or invalid.");
      return { valid: false, issues };
    }
    const annotation = value as unknown as PersistedCanonicalAnnotation;
    if (
      annotation.pair_id !== expected.pairId ||
      annotation.sample_id !== expected.sampleId ||
      annotation.variant !== expected.variant
    ) {
      add(issues, "ANNOTATION", path, "IDENTITY", "Annotation identity does not match its sample.");
    }
    if (
      annotation.temporal.total_frames !== expected.totalFrames ||
      annotation.temporal.fps !== expected.fps ||
      annotation.render.width !== expected.width ||
      annotation.render.height !== expected.height
    ) {
      add(issues, "ANNOTATION", path, "MEDIA_METADATA", "Frame count, FPS, or resolution differs from pair metadata.");
    }
    const category = taxonomy.categories.find(
      (entry) => entry.id === annotation.labels.major_category,
    );
    if (
      category === undefined ||
      !category.subtypes.some((entry) => entry.id === annotation.labels.subtype)
    ) {
      add(issues, "ANNOTATION", path, "TAXONOMY", "Annotation taxonomy reference is unknown.");
    }
    const frameValues = [
      annotation.temporal.violation_start_frame,
      annotation.temporal.violation_end_frame,
      annotation.temporal.cause_frame,
      annotation.temporal.expected_effect_frame,
      annotation.temporal.observed_effect_frame,
    ];
    if (
      frameValues.some(
        (frame) =>
          frame !== null &&
          (!Number.isSafeInteger(frame) || frame < 1 || frame > expected.totalFrames),
      )
    ) {
      add(issues, "ANNOTATION", path, "FRAME_RANGE", "Annotation references a frame outside the video.");
    }
    const start = annotation.temporal.violation_start_frame;
    const end = annotation.temporal.violation_end_frame;
    if ((start === null) !== (end === null) || (start !== null && end !== null && start > end)) {
      add(issues, "ANNOTATION", path, "FRAME_ORDER", "Violation start/end semantics are invalid.");
    }
    if (
      annotation.reproducibility.pair_seed !== expected.pairSeed ||
      !/^[a-f0-9]{64}$/.test(annotation.reproducibility.script_sha256) ||
      annotation.reproducibility.generator_version === "" ||
      annotation.reproducibility.blender_version === ""
    ) {
      add(issues, "ANNOTATION", path, "REPRODUCIBILITY", "Required reproducibility metadata is invalid.");
    }
    return { valid: issues.length === 0, issues };
  }
}

export class SampleValidator {
  public async validate(
    directory: string,
    pair: PairMetadata,
    variant: Variant,
    taxonomy: Taxonomy,
  ): Promise<DatasetValidationResult> {
    const issues: DatasetValidationIssue[] = [];
    const videoPath = join(directory, "video.mp4");
    const annotationPath = join(directory, "annotation.json");
    const framesDirectory = join(directory, "frames");
    if (!(await exists(videoPath))) add(issues, "SAMPLE", videoPath, "MISSING_VIDEO", "Video artifact is missing.");
    const annotation = await loadJson<PersistedCanonicalAnnotation>(annotationPath);
    const expectedSampleId = sampleId(pair.pair_id, variant);
    issues.push(
      ...new AnnotationValidator().validate(
        annotation,
        {
          pairId: pair.pair_id,
          sampleId: expectedSampleId,
          variant,
          totalFrames: pair.expected_media.total_frames,
          fps: pair.expected_media.fps,
          width: pair.expected_media.width,
          height: pair.expected_media.height,
          pairSeed: pair.base_seed,
        },
        taxonomy,
        annotationPath,
      ).issues,
    );
    try {
      const frameFiles = (await readdir(framesDirectory)).sort();
      const expected = Array.from(
        { length: pair.expected_media.total_frames },
        (_, index) => frameFileName(index + 1),
      );
      if (
        frameFiles.length !== expected.length ||
        frameFiles.some((name, index) => name !== expected[index])
      ) {
        add(issues, "SAMPLE", framesDirectory, "FRAME_FILES", "Frame files do not exactly match the one-based frame contract.");
      }
    } catch {
      add(issues, "SAMPLE", framesDirectory, "MISSING_FRAMES", "Frame directory is missing.");
    }
    return { valid: issues.length === 0, issues };
  }
}

export class PairValidator {
  public async validate(
    directory: string,
    expectedPairId: string,
    taxonomy: Taxonomy,
  ): Promise<DatasetValidationResult> {
    const issues: DatasetValidationIssue[] = [];
    const pair = await loadJson<PairMetadata>(join(directory, "pair.json"));
    if (
      pair === null ||
      pair.schema_version !== "1.0" ||
      pair.pair_id !== expectedPairId ||
      pair.correct_sample_id !== `${expectedPairId}_correct` ||
      pair.incorrect_sample_id !== `${expectedPairId}_incorrect` ||
      !Number.isSafeInteger(pair.base_seed) ||
      !isRecord(pair.expected_media) ||
      !Number.isSafeInteger(pair.expected_media.total_frames) ||
      pair.expected_media.total_frames < 1 ||
      typeof pair.expected_media.fps !== "number" ||
      pair.expected_media.fps <= 0 ||
      !Number.isSafeInteger(pair.expected_media.width) ||
      !Number.isSafeInteger(pair.expected_media.height) ||
      !["train", "validation", "test"].includes(pair.split)
    ) {
      add(issues, "PAIR", join(directory, "pair.json"), "PAIR_METADATA", "Pair metadata is missing or inconsistent.");
      return { valid: false, issues };
    }
    for (const required of ["parameters.json", "script.py"]) {
      if (!(await exists(join(directory, required)))) {
        add(issues, "PAIR", join(directory, required), "MISSING_FILE", `${required} is missing.`);
      }
    }
    for (const variant of ["correct", "incorrect"] as const) {
      issues.push(
        ...(await new SampleValidator().validate(
          join(directory, variant),
          pair,
          variant,
          taxonomy,
        )).issues,
      );
    }
    if (!pair.dummy_artifacts) {
      issues.push(...(await new RealPairValidator().validate(directory, pair)).issues);
    }
    return { valid: issues.length === 0, issues };
  }
}

export class DatasetValidator {
  public async validate(root: string): Promise<DatasetValidationResult> {
    const issues: DatasetValidationIssue[] = [];
    for (const required of [
      "dataset.json",
      "manifest.jsonl",
      "taxonomy.json",
      "splits/train.txt",
      "splits/validation.txt",
      "splits/test.txt",
    ]) {
      if (!(await exists(join(root, required)))) {
        add(issues, "DATASET", required, "MISSING_FILE", `${required} is missing.`);
      }
    }
    const taxonomy = await loadJson<Taxonomy>(join(root, "taxonomy.json"));
    if (taxonomy === null) {
      add(issues, "DATASET", "taxonomy.json", "TAXONOMY", "Taxonomy is invalid.");
      return { valid: false, issues };
    }
    const metadata = await loadJson<{
      schema_version: string;
      published_pair_count: number;
      frame_convention: string;
      annotation_schema_version: string;
    }>(join(root, "dataset.json"));
    if (
      metadata === null ||
      metadata.schema_version !== "1.0" ||
      metadata.frame_convention !== "ONE_BASED_INCLUSIVE" ||
      metadata.annotation_schema_version !== "1.0" ||
      !Number.isSafeInteger(metadata.published_pair_count)
    ) {
      add(issues, "DATASET", "dataset.json", "DATASET_METADATA", "Dataset metadata is invalid.");
    }
    let records: ManifestRecord[] = [];
    try {
      const lines = (await readFile(join(root, "manifest.jsonl"), "utf8"))
        .split(/\r?\n/)
        .filter(Boolean);
      records = lines.map((line) => {
        const raw = JSON.parse(line) as {
          sample_id: string;
          pair_id: string;
          variant: Variant;
          split: ManifestRecord["split"];
          video: string;
          annotation: string;
        };
        return {
          sampleId: raw.sample_id,
          pairId: raw.pair_id,
          variant: raw.variant,
          split: raw.split,
          video: raw.video,
          annotation: raw.annotation,
        };
      });
    } catch {
      add(issues, "DATASET", "manifest.jsonl", "MANIFEST", "Manifest is not valid JSON Lines.");
    }
    const pairGroups = new Map<string, ManifestRecord[]>();
    const sampleIds = new Set<string>();
    for (const record of records) {
      if (
        !/^pair_\d{6}$/.test(record.pairId) ||
        record.sampleId !== `${record.pairId}_${record.variant}` ||
        sampleIds.has(record.sampleId) ||
        record.video !==
          `samples/${record.pairId}/${record.variant}/video.mp4` ||
        record.annotation !==
          `samples/${record.pairId}/${record.variant}/annotation.json`
      ) {
        add(issues, "DATASET", "manifest.jsonl", "MANIFEST_RECORD", "Manifest identity or canonical path is invalid.");
      }
      sampleIds.add(record.sampleId);
      const paths = [record.video, record.annotation];
      if (
        paths.some(
          (path) =>
            isAbsolute(path) ||
            path.includes("\\") ||
            path.split("/").includes(".."),
        )
      ) {
        add(issues, "DATASET", "manifest.jsonl", "MANIFEST_PATH", "Manifest paths must be normalized dataset-relative paths.");
        continue;
      }
      for (const path of paths) {
        if (!(await exists(join(root, ...path.split("/"))))) {
          add(issues, "DATASET", path, "MANIFEST_TARGET", "Manifest references an unpublished artifact.");
        }
      }
      const group = pairGroups.get(record.pairId) ?? [];
      group.push(record);
      pairGroups.set(record.pairId, group);
    }
    for (const [id, group] of pairGroups) {
      if (
        group.length !== 2 ||
        new Set(group.map((entry) => entry.variant)).size !== 2 ||
        new Set(group.map((entry) => entry.split)).size !== 1
      ) {
        add(issues, "DATASET", id, "PAIR_MANIFEST", "Pair variants must have two records in one split.");
      }
      issues.push(
        ...(await new PairValidator().validate(join(root, "samples", id), id, taxonomy)).issues,
      );
    }
    if (
      metadata !== null &&
      metadata.published_pair_count !== pairGroups.size
    ) {
      add(issues, "DATASET", "dataset.json", "PUBLISHED_COUNT", "Published pair count does not match the manifest.");
    }
    try {
      const sampleDirectories = await readdir(join(root, "samples"), {
        withFileTypes: true,
      });
      for (const entry of sampleDirectories) {
        if (entry.isDirectory() && !pairGroups.has(entry.name)) {
          add(
            issues,
            "DATASET",
            `samples/${entry.name}`,
            "UNINDEXED_PAIR",
            "Published pair directory is not represented in the manifest.",
          );
        }
      }
    } catch {
      add(issues, "DATASET", "samples", "MISSING_SAMPLES", "Samples directory is missing.");
    }
    const memberships = new Map<string, string[]>();
    for (const split of ["train", "validation", "test"] as const) {
      try {
        const ids = new Set(
          (await readFile(join(root, "splits", `${split}.txt`), "utf8"))
            .split(/\r?\n/)
            .filter(Boolean),
        );
        for (const id of ids) {
          const list = memberships.get(id) ?? [];
          list.push(split);
          memberships.set(id, list);
        }
        for (const [id, group] of pairGroups) {
          if (group[0]?.split === split && !ids.has(id)) {
            add(issues, "DATASET", `splits/${split}.txt`, "SPLIT_MEMBERSHIP", `${id} is missing from its split file.`);
          }
        }
      } catch {
        // Already reported as a missing required file.
      }
    }
    for (const [id, group] of pairGroups) {
      const expectedSplit = group[0]?.split;
      const actual = memberships.get(id) ?? [];
      if (
        expectedSplit === undefined ||
        actual.length !== 1 ||
        actual[0] !== expectedSplit
      ) {
        add(issues, "DATASET", id, "PAIR_SAFE_SPLIT", "A published pair must belong to exactly one matching split.");
      }
    }
    if (relative(root, root).startsWith("..")) {
      add(issues, "DATASET", root, "ROOT", "Dataset root is invalid.");
    }
    return { valid: issues.length === 0, issues };
  }
}

export async function loadTaxonomy(path: string): Promise<Taxonomy> {
  const taxonomy = await loadJson<Taxonomy>(path);
  if (taxonomy === null) throw new Error(`Could not load taxonomy: ${path}`);
  return taxonomy;
}
