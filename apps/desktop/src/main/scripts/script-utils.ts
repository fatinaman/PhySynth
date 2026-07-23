import { createHash } from "node:crypto";
import {
  MAX_SCRIPT_SOURCE_BYTES,
  type ScriptHashResult,
} from "../../../../../packages/contracts/src/script.js";

export const BUILT_IN_SCRIPT_NAME = "PhySynth Safe Blender Example";
export const BUILT_IN_SCRIPT_SOURCE = `import bpy

print("PhySynth validation OK")
print("Blender version:", bpy.app.version_string)
`;

export function scriptByteLength(source: string): number {
  return Buffer.byteLength(source, "utf8");
}

export function hashScriptSource(source: unknown): ScriptHashResult {
  if (typeof source !== "string") {
    return {
      ok: false,
      code: "SCRIPT_INVALID",
      message: "Script source must be a string.",
      byteLength: 0,
    };
  }
  const byteLength = scriptByteLength(source);
  if (byteLength > MAX_SCRIPT_SOURCE_BYTES) {
    return {
      ok: false,
      code: "SCRIPT_TOO_LARGE",
      message: `Script exceeds the ${MAX_SCRIPT_SOURCE_BYTES}-byte limit.`,
      byteLength,
    };
  }
  return {
    ok: true,
    sha256: createHash("sha256").update(source, "utf8").digest("hex"),
    byteLength,
  };
}
