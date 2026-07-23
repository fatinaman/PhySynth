import { access, constants } from "node:fs/promises";
import type {
  BlenderInstallation,
} from "../../../../../packages/contracts/src/domain.js";
import {
  linuxStandardCandidates,
  pathCandidates,
  windowsStandardCandidates,
} from "./path-candidates.js";
import { verifyBlenderExecutable } from "./verifier.js";

export interface DiscoveryCandidate {
  readonly path: string;
  readonly source: BlenderInstallation["source"];
}

export interface BlenderDiscoveryOptions {
  readonly savedPath: string | null;
  readonly platform?: NodeJS.Platform;
  readonly environment?: NodeJS.ProcessEnv;
  readonly canExecute?: (path: string) => Promise<boolean>;
  readonly standardCandidates?: () => Promise<readonly string[]>;
  readonly verify?: (
    path: string,
    source: BlenderInstallation["source"],
  ) => Promise<BlenderInstallation | null>;
}

async function defaultCanExecute(path: string): Promise<boolean> {
  try {
    await access(
      path,
      process.platform === "win32" ? constants.F_OK : constants.X_OK,
    );
    return true;
  } catch {
    return false;
  }
}

export async function orderedDiscoveryCandidates(
  options: BlenderDiscoveryOptions,
): Promise<readonly DiscoveryCandidate[]> {
  const platform = options.platform ?? process.platform;
  const environment = options.environment ?? process.env;
  const standard =
    options.standardCandidates ??
    (() =>
      platform === "win32"
        ? windowsStandardCandidates(environment)
        : Promise.resolve(linuxStandardCandidates()));

  const candidates: DiscoveryCandidate[] = [];
  if (options.savedPath !== null && options.savedPath.trim() !== "") {
    candidates.push({ path: options.savedPath, source: "SAVED" });
  }
  candidates.push(
    ...pathCandidates(platform, environment.PATH ?? environment.Path).map((path) => ({
      path,
      source: "PATH" as const,
    })),
  );
  candidates.push(
    ...(await standard()).map((path) => ({
      path,
      source: "STANDARD_LOCATION" as const,
    })),
  );

  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    const key =
      platform === "win32" ? candidate.path.toLowerCase() : candidate.path;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function discoverBlender(
  options: BlenderDiscoveryOptions,
): Promise<BlenderInstallation | null> {
  const canExecute = options.canExecute ?? defaultCanExecute;
  const verify = options.verify ?? verifyBlenderExecutable;
  for (const candidate of await orderedDiscoveryCandidates(options)) {
    if (!(await canExecute(candidate.path))) continue;
    const installation = await verify(candidate.path, candidate.source);
    if (installation !== null) return installation;
  }
  return null;
}
