import type {
  BlenderCompatibility,
  BlenderVersion,
} from "../../../../../packages/contracts/src/domain.js";

const BLENDER_VERSION_PATTERN =
  /(?:^|\s)Blender\s+(\d+)\.(\d+)(?:\.(\d+))?(?:\s|$)/im;

export function parseBlenderVersion(output: string): BlenderVersion | null {
  const match = BLENDER_VERSION_PATTERN.exec(output);
  if (match === null) {
    return null;
  }

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3] ?? "0");
  if (![major, minor, patch].every(Number.isSafeInteger)) {
    return null;
  }

  return {
    major,
    minor,
    patch,
    raw: match[0].trim(),
  };
}

export function classifyBlenderVersion(
  version: BlenderVersion,
): BlenderCompatibility {
  if (version.major < 4 || (version.major === 4 && version.minor < 5)) {
    return "UNSUPPORTED";
  }
  if (version.major === 4 && version.minor === 5) {
    return "SUPPORTED";
  }
  return "UNTESTED_BUT_ALLOWED";
}

export function compatibilityMessage(
  compatibility: BlenderCompatibility,
): string {
  switch (compatibility) {
    case "SUPPORTED":
      return "Blender 4.5 LTS is supported.";
    case "UNTESTED_BUT_ALLOWED":
      return "Newer Blender version detected. It has not been fully validated with PhySynth, but generation may still work.";
    case "UNSUPPORTED":
      return "This Blender version is older than the supported Blender 4.5 LTS baseline.";
  }
}
