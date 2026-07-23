import {
  BLENDER_EVENT_PREFIX,
  BLENDER_PROTOCOL_VERSION,
  type BlenderEvent,
} from "../../../../../packages/contracts/src/protocol.js";

export type ParsedBlenderLine =
  | { readonly kind: "OUTPUT"; readonly line: string }
  | { readonly kind: "EVENT"; readonly line: string; readonly event: BlenderEvent }
  | { readonly kind: "MALFORMED_EVENT"; readonly line: string };

const KNOWN_EVENT_TYPES = new Set<BlenderEvent["type"]>([
  "RUNTIME_READY",
  "SIMULATION_STARTED",
  "SCENARIO_READY",
  "VARIANT_STARTED",
  "FRAME_PROGRESS",
  "VARIANT_COMPLETE",
  "ANNOTATION_COMPLETE",
  "PAIR_VALIDATION_READY",
  "VALIDATION_COMPLETE",
  "WARNING",
  "ERROR",
]);

export function parseBlenderOutputLine(
  line: string,
  expectedJobId: string,
): ParsedBlenderLine {
  if (!line.startsWith(BLENDER_EVENT_PREFIX)) {
    return { kind: "OUTPUT", line };
  }
  try {
    const value: unknown = JSON.parse(line.slice(BLENDER_EVENT_PREFIX.length));
    if (
      typeof value !== "object" ||
      value === null ||
      !("protocol_version" in value) ||
      value.protocol_version !== BLENDER_PROTOCOL_VERSION ||
      !("job_id" in value) ||
      value.job_id !== expectedJobId ||
      !("type" in value) ||
      typeof value.type !== "string" ||
      !KNOWN_EVENT_TYPES.has(value.type as BlenderEvent["type"])
    ) {
      return { kind: "MALFORMED_EVENT", line };
    }
    return { kind: "EVENT", line, event: value as BlenderEvent };
  } catch {
    return { kind: "MALFORMED_EVENT", line };
  }
}

export class LineBuffer {
  private pending = "";

  public push(chunk: string): readonly string[] {
    this.pending += chunk;
    const parts = this.pending.split(/\r?\n/);
    this.pending = parts.pop() ?? "";
    return parts;
  }

  public flush(): string | null {
    if (this.pending === "") return null;
    const line = this.pending;
    this.pending = "";
    return line;
  }
}

export function blenderInvocationArguments(
  bootstrapPath: string,
  jobPath: string,
): readonly string[] {
  return [
    "--background",
    "--python-exit-code",
    "1",
    "--python",
    bootstrapPath,
    "--",
    "--job",
    jobPath,
  ];
}
