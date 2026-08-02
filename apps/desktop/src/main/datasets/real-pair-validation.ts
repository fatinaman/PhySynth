import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type {
  DatasetValidationIssue,
  DatasetValidationResult,
  PairMetadata,
} from "../../../../../packages/contracts/src/dataset.js";
import type { PairScenarioConfig } from "../../../../../packages/contracts/src/generator.js";
import { isPhysicsTemplateId } from "../../../../../packages/contracts/src/templates.js";

type RecordValue = Record<string, unknown>;

const record = (value: unknown): value is RecordValue =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const load = async (path: string): Promise<RecordValue> =>
  JSON.parse(await readFile(path, "utf8")) as RecordValue;

function issue(
  issues: DatasetValidationIssue[],
  path: string,
  code: string,
  message: string,
): void {
  issues.push({ scope: "PAIR", path, code, message });
}

function canonicalBase(annotation: RecordValue): unknown {
  const reproducibility = record(annotation.reproducibility)
    ? annotation.reproducibility
    : {};
  return {
    objects: annotation.objects,
    render: annotation.render,
    pair_seed: reproducibility.pair_seed,
    scenario_parameters: reproducibility.scenario_parameters,
  };
}

export class RealPairValidator {
  public async validate(
    directory: string,
    pair: PairMetadata,
  ): Promise<DatasetValidationResult> {
    const issues: DatasetValidationIssue[] = [];
    let scenario: PairScenarioConfig;
    let correct: RecordValue;
    let incorrect: RecordValue;
    try {
      scenario = JSON.parse(
        await readFile(join(directory, "parameters.json"), "utf8"),
      ) as PairScenarioConfig;
      correct = await load(join(directory, "correct", "annotation.json"));
      incorrect = await load(join(directory, "incorrect", "annotation.json"));
    } catch {
      issue(issues, directory, "REAL_METADATA", "Real generator metadata is unreadable.");
      return { valid: false, issues };
    }
    if (
      !isPhysicsTemplateId(scenario.generator_id) ||
      scenario.pair_seed !== pair.base_seed ||
      scenario.pair_id !== pair.pair_id
    ) {
      issue(issues, "parameters.json", "SCENARIO_IDENTITY", "Scenario identity or seed is inconsistent.");
    }
    if (
      JSON.stringify(canonicalBase(correct)) !==
      JSON.stringify(canonicalBase(incorrect))
    ) {
      issue(issues, directory, "PAIR_INVARIANT", "Correct and incorrect base configurations differ.");
    }
    for (const variant of ["correct", "incorrect"] as const) {
      const video = join(directory, variant, "video.mp4");
      try {
        if ((await stat(video)).size < 1_024) {
          issue(issues, video, "MEDIA_EMPTY", "Real MP4 is empty or implausibly small.");
        }
      } catch {
        issue(issues, video, "MISSING_VIDEO", "Real MP4 is missing.");
      }
    }
    this.validateAnnotation(correct, scenario, false, issues, "correct/annotation.json");
    this.validateAnnotation(incorrect, scenario, true, issues, "incorrect/annotation.json");
    const correctFrames = Array.isArray(correct.frames) ? correct.frames : [];
    const incorrectFrames = Array.isArray(incorrect.frames) ? incorrect.frames : [];
    const firstCorrect = record(correctFrames[0]) ? correctFrames[0].objects : null;
    const firstIncorrect = record(incorrectFrames[0]) ? incorrectFrames[0].objects : null;
    if (JSON.stringify(firstCorrect) !== JSON.stringify(firstIncorrect)) {
      issue(issues, directory, "INITIAL_STATE", "Pair variants do not share the same initial object state.");
    }
    return { valid: issues.length === 0, issues };
  }

  private validateAnnotation(
    annotation: RecordValue,
    scenario: PairScenarioConfig,
    invalid: boolean,
    issues: DatasetValidationIssue[],
    path: string,
  ): void {
    const temporal = record(annotation.temporal) ? annotation.temporal : {};
    const events = Array.isArray(annotation.events) ? annotation.events : [];
    const relationships = Array.isArray(annotation.relationships)
      ? annotation.relationships
      : [];
    const eventIds = new Set(
      events.filter(record).map((event) => String(event.event_id)),
    );
    for (const event of events.filter(record)) {
      const frame = event.frame;
      if (
        !Number.isSafeInteger(frame) ||
        Number(frame) < 1 ||
        Number(frame) > scenario.frame_count
      ) {
        issue(issues, path, "EVENT_FRAME", "Physics event frame is outside the video.");
      }
    }
    for (const relationship of relationships.filter(record)) {
      if (
        !eventIds.has(String(relationship.cause_event)) ||
        !eventIds.has(String(relationship.effect_event))
      ) {
        issue(issues, path, "EVENT_REFERENCE", "Causal relationship references an unknown event.");
      }
    }
    if (invalid) {
      if (
        annotation.variant !== "incorrect" ||
        !record(annotation.labels) ||
        annotation.labels.validity !== "INVALID" ||
        annotation.labels.major_category !== "TEMPORAL_CAUSAL" ||
        annotation.labels.subtype !== "EFFECT_BEFORE_CAUSE" ||
        !Number.isSafeInteger(temporal.observed_effect_frame) ||
        !Number.isSafeInteger(temporal.cause_frame) ||
        Number(temporal.observed_effect_frame) >= Number(temporal.cause_frame)
      ) {
        issue(issues, path, "TEMPORAL_EVIDENCE", "Incorrect temporal evidence contradicts its label.");
      }
    } else if (
      Number(temporal.cause_frame) >= Number(temporal.expected_effect_frame) ||
      temporal.observed_effect_frame !== temporal.expected_effect_frame
    ) {
      issue(issues, path, "CORRECT_ORDER", "Correct sample does not preserve cause-before-effect ordering.");
    }
    const frames = Array.isArray(annotation.frames) ? annotation.frames : [];
    const expectedObjectIds = scenario.objects.map(({ object_id }) => object_id);
    if (frames.length !== scenario.frame_count) {
      issue(issues, path, "FRAME_ANNOTATIONS", "Per-frame annotation count is incorrect.");
    }
    for (const frame of frames.filter(record)) {
      const objects = Array.isArray(frame.objects) ? frame.objects : [];
      const ids = objects.filter(record).map((object) => object.object_id);
      if (JSON.stringify(ids) !== JSON.stringify(expectedObjectIds)) {
        issue(issues, path, "OBJECT_IDS", "Stable object IDs are missing from a frame.");
      }
      for (const object of objects.filter(record)) {
        if (object.bbox_2d === null || object.bbox_2d === undefined) continue;
        if (!record(object.bbox_2d)) {
          issue(issues, path, "BOUNDING_BOX", "Bounding box has invalid shape.");
          continue;
        }
        const box = object.bbox_2d;
        const values = ["x_min", "y_min", "x_max", "y_max"].map((key) =>
          Number(box[key]),
        );
        if (
          values.some((value) => !Number.isSafeInteger(value)) ||
          values[0]! < 0 ||
          values[1]! < 0 ||
          values[2]! >= scenario.resolution.width ||
          values[3]! >= scenario.resolution.height ||
          values[0]! > values[2]! ||
          values[1]! > values[3]!
        ) {
          issue(issues, path, "BOUNDING_BOX", "Projected bounding box is outside image bounds.");
        }
      }
    }
    this.validateSelectedAnnotations(annotation, scenario, issues, path);
  }

  private validateSelectedAnnotations(
    annotation: RecordValue,
    scenario: PairScenarioConfig,
    issues: DatasetValidationIssue[],
    path: string,
  ): void {
    const supported = new Set([
      "VALIDITY", "MAJOR_CATEGORY", "VIOLATION_SUBTYPE",
      "VIOLATION_START_FRAME", "VIOLATION_END_FRAME", "CAUSE_FRAME",
      "EXPECTED_EFFECT_FRAME", "OBSERVED_EFFECT_FRAME", "OBJECT_IDS",
      "OBJECT_CLASSES", "OBJECT_TRANSFORMS", "OBJECT_VELOCITY",
      "OBJECT_ANGULAR_VELOCITY", "OBJECT_MASS", "OBJECT_FRICTION",
      "OBJECT_RESTITUTION", "BOUNDING_BOXES_2D", "OBJECT_TRACKS",
      "SAMPLE_SEED", "BLENDER_VERSION", "SCRIPT_HASH",
      "SIMULATION_PARAMETERS", "RENDER_SETTINGS",
    ]);
    for (const selected of scenario.selected_annotations) {
      if (!supported.has(selected)) {
        issue(issues, path, "ANNOTATION_UNSUPPORTED", `Selected annotation ${selected} is unsupported.`);
      }
    }
    const frames = Array.isArray(annotation.frames) ? annotation.frames : [];
    const firstFrame = record(frames[0]) && Array.isArray(frames[0].objects)
      ? frames[0].objects.find(record)
      : undefined;
    if (
      scenario.selected_annotations.includes("OBJECT_TRANSFORMS") &&
      (!record(firstFrame) || !record(firstFrame.transform))
    ) {
      issue(issues, path, "ANNOTATION_MISSING", "Selected object transforms are missing.");
    }
    if (
      scenario.selected_annotations.includes("BOUNDING_BOXES_2D") &&
      (!record(firstFrame) || !("bbox_2d" in firstFrame))
    ) {
      issue(issues, path, "ANNOTATION_MISSING", "Selected 2D bounding boxes are missing.");
    }
  }
}

