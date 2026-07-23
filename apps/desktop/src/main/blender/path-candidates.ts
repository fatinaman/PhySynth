import { readdir } from "node:fs/promises";
import { posix, win32 } from "node:path";

interface DirectoryEntryLike {
  readonly name: string;
  isDirectory(): boolean;
}

type DirectoryReader = (
  path: string,
) => Promise<readonly DirectoryEntryLike[]>;

export function pathCandidates(
  platform: NodeJS.Platform,
  pathValue: string | undefined,
): readonly string[] {
  if (pathValue === undefined || pathValue.trim() === "") {
    return [];
  }
  const executable = platform === "win32" ? "blender.exe" : "blender";
  const separator = platform === "win32" ? ";" : ":";
  const joinPath = platform === "win32" ? win32.join : posix.join;
  return pathValue
    .split(separator)
    .map((directory) => directory.trim().replace(/^"|"$/g, ""))
    .filter((directory) => directory.length > 0)
    .map((directory) => joinPath(directory, executable));
}

export function linuxStandardCandidates(): readonly string[] {
  return [
    "/usr/bin/blender",
    "/usr/local/bin/blender",
    "/snap/bin/blender",
    "/opt/blender/blender",
  ];
}

export async function windowsStandardCandidates(
  environment: NodeJS.ProcessEnv,
  readDirectory: DirectoryReader = async (path) =>
    readdir(path, { withFileTypes: true }),
): Promise<readonly string[]> {
  const roots = [
    environment.ProgramFiles,
    environment["ProgramFiles(x86)"],
  ].filter((value): value is string => value !== undefined && value !== "");

  const candidates: string[] = [];
  for (const root of [...new Set(roots)]) {
    const foundation = win32.join(root, "Blender Foundation");
    try {
      const entries = await readDirectory(foundation);
      const versions = entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort((left, right) =>
          right.localeCompare(left, undefined, { numeric: true }),
        );
      for (const versionDirectory of versions) {
        candidates.push(win32.join(foundation, versionDirectory, "blender.exe"));
      }
      candidates.push(win32.join(foundation, "blender.exe"));
    } catch {
      // A missing or unreadable standard installation root is expected.
    }
  }
  return candidates;
}
