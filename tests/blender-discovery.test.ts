import assert from "node:assert/strict";
import test from "node:test";
import type { BlenderInstallation } from "../packages/contracts/src/domain.ts";
import {
  discoverBlender,
  orderedDiscoveryCandidates,
} from "../apps/desktop/src/main/blender/discovery.ts";
import {
  linuxStandardCandidates,
  pathCandidates,
  windowsStandardCandidates,
} from "../apps/desktop/src/main/blender/path-candidates.ts";
import {
  classifyBlenderVersion,
  parseBlenderVersion,
} from "../apps/desktop/src/main/blender/version-policy.ts";

test("parses release, LTS, and missing-patch Blender version output", () => {
  assert.deepEqual(parseBlenderVersion("Blender 4.5.11 LTS\nbuild date"), {
    major: 4,
    minor: 5,
    patch: 11,
    raw: "Blender 4.5.11",
  });
  assert.deepEqual(parseBlenderVersion("info\nBlender 5.0\n"), {
    major: 5,
    minor: 0,
    patch: 0,
    raw: "Blender 5.0",
  });
  assert.equal(parseBlenderVersion("not blender"), null);
});

test("applies the Blender 4.5 LTS compatibility policy", () => {
  const version = (major: number, minor: number, patch = 0) => ({
    major,
    minor,
    patch,
    raw: `Blender ${major}.${minor}.${patch}`,
  });
  assert.equal(classifyBlenderVersion(version(4, 4)), "UNSUPPORTED");
  assert.equal(classifyBlenderVersion(version(4, 5, 99)), "SUPPORTED");
  assert.equal(
    classifyBlenderVersion(version(4, 6)),
    "UNTESTED_BUT_ALLOWED",
  );
  assert.equal(
    classifyBlenderVersion(version(5, 0)),
    "UNTESTED_BUT_ALLOWED",
  );
});

test("builds host-independent PATH candidates", () => {
  assert.deepEqual(pathCandidates("win32", "C:\\Tools;D:\\Blender"), [
    "C:\\Tools\\blender.exe",
    "D:\\Blender\\blender.exe",
  ]);
  assert.deepEqual(pathCandidates("linux", "/tools:/opt/blender"), [
    "/tools/blender",
    "/opt/blender/blender",
  ]);
});

test("lists expected Linux standard locations in priority order", () => {
  assert.deepEqual(linuxStandardCandidates().slice(0, 2), [
    "/usr/bin/blender",
    "/usr/local/bin/blender",
  ]);
});

test("sorts standard Windows Blender versions newest first", async () => {
  const candidates = await windowsStandardCandidates(
    { ProgramFiles: "C:\\Program Files" },
    async () => [
        { name: "Blender 4.5", isDirectory: () => true },
        { name: "Blender 5.0", isDirectory: () => true },
        { name: "readme.txt", isDirectory: () => false },
      ],
  );
  assert.equal(
    candidates[0],
    "C:\\Program Files\\Blender Foundation\\Blender 5.0\\blender.exe",
  );
  assert.equal(
    candidates[1],
    "C:\\Program Files\\Blender Foundation\\Blender 4.5\\blender.exe",
  );
});

test("orders saved, PATH, then standard candidates and removes duplicates", async () => {
  const candidates = await orderedDiscoveryCandidates({
    savedPath: "/saved/blender",
    platform: "linux",
    environment: { PATH: "/path-a:/path-b" },
    standardCandidates: async () => ["/usr/bin/blender", "/path-a/blender"],
  });
  assert.deepEqual(
    candidates.map(({ path, source }) => [path, source]),
    [
      ["/saved/blender", "SAVED"],
      ["/path-a/blender", "PATH"],
      ["/path-b/blender", "PATH"],
      ["/usr/bin/blender", "STANDARD_LOCATION"],
    ],
  );
});

test("discovery verifies candidates in order and stops at first valid Blender", async () => {
  const attempts: string[] = [];
  const installation: BlenderInstallation = {
    executablePath: "/path/blender",
    version: { major: 4, minor: 5, patch: 2, raw: "Blender 4.5.2" },
    compatibility: "SUPPORTED",
    source: "PATH",
  };
  const result = await discoverBlender({
    savedPath: "/saved/blender",
    platform: "linux",
    environment: { PATH: "/path" },
    standardCandidates: async () => ["/usr/bin/blender"],
    canExecute: async () => true,
    verify: async (path) => {
      attempts.push(path);
      return path === "/path/blender" ? installation : null;
    },
  });
  assert.equal(result, installation);
  assert.deepEqual(attempts, ["/saved/blender", "/path/blender"]);
});
