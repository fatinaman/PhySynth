import type {
  CausalRelationship,
  TemporalPhysicsEvent,
} from "../../../../../packages/contracts/src/generator.js";

export interface PixelBoundingBox {
  readonly x_min: number;
  readonly y_min: number;
  readonly x_max: number;
  readonly y_max: number;
}

export function isValidPixelBoundingBox(
  box: PixelBoundingBox,
  width: number,
  height: number,
): boolean {
  return (
    [box.x_min, box.y_min, box.x_max, box.y_max].every(Number.isSafeInteger) &&
    box.x_min >= 0 &&
    box.y_min >= 0 &&
    box.x_min <= box.x_max &&
    box.y_min <= box.y_max &&
    box.x_max < width &&
    box.y_max < height
  );
}

export function validateTemporalGraph(
  events: readonly TemporalPhysicsEvent[],
  relationships: readonly CausalRelationship[],
  totalFrames: number,
): readonly string[] {
  const issues: string[] = [];
  const byId = new Map(events.map((event) => [event.event_id, event]));
  for (const event of events) {
    if (
      !Number.isSafeInteger(event.frame) ||
      event.frame < 1 ||
      event.frame > totalFrames
    ) {
      issues.push(`Event ${event.event_id} has an invalid frame.`);
    }
  }
  for (const relationship of relationships) {
    const cause = byId.get(relationship.cause_event);
    const effect = byId.get(relationship.effect_event);
    if (cause === undefined || effect === undefined) {
      issues.push(`Relationship ${relationship.relationship_id} has a missing reference.`);
      continue;
    }
    const actuallyViolated = effect.frame < cause.frame;
    if (actuallyViolated !== relationship.violated) {
      issues.push(`Relationship ${relationship.relationship_id} contradicts event frames.`);
    }
  }
  return issues;
}

