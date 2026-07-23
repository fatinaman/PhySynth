import { spawn } from "node:child_process";
import type {
  BlenderInstallation,
} from "../../../../../packages/contracts/src/domain.js";
import {
  classifyBlenderVersion,
  parseBlenderVersion,
} from "./version-policy.js";

const MAX_VERSION_OUTPUT = 64 * 1024;
const VERSION_TIMEOUT_MS = 10_000;

export async function verifyBlenderExecutable(
  executablePath: string,
  source: BlenderInstallation["source"],
): Promise<BlenderInstallation | null> {
  return new Promise((resolve) => {
    const child = spawn(executablePath, ["--version"], {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    let settled = false;

    const finish = (installation: BlenderInstallation | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(installation);
    };

    const capture = (chunk: Buffer): void => {
      if (output.length < MAX_VERSION_OUTPUT) {
        output += chunk.toString("utf8").slice(
          0,
          MAX_VERSION_OUTPUT - output.length,
        );
      }
    };

    child.stdout.on("data", capture);
    child.stderr.on("data", capture);
    child.once("error", () => finish(null));
    child.once("close", (exitCode) => {
      if (exitCode !== 0) {
        finish(null);
        return;
      }
      const version = parseBlenderVersion(output);
      finish(
        version === null
          ? null
          : {
              executablePath,
              version,
              compatibility: classifyBlenderVersion(version),
              source,
            },
      );
    });

    const timeout = setTimeout(() => {
      child.kill();
      finish(null);
    }, VERSION_TIMEOUT_MS);
  });
}
