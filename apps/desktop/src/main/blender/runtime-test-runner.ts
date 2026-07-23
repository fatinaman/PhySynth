import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, type WriteStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { BrowserWindow } from "electron";
import type { BlenderInstallation } from "../../../../../packages/contracts/src/domain.js";
import {
  BLENDER_PROTOCOL_VERSION,
  type BlenderEvent,
  type BlenderJobEnvelope,
} from "../../../../../packages/contracts/src/protocol.js";
import {
  DESKTOP_IPC_CHANNELS,
  type RuntimeTestStatus,
} from "../../shared/desktop-api.js";
import {
  blenderInvocationArguments,
  LineBuffer,
  parseBlenderOutputLine,
} from "./process-protocol.js";

interface RuntimeTestRunnerOptions {
  readonly jobsRoot: string;
  readonly bootstrapPath: string;
  readonly windows: () => readonly BrowserWindow[];
}

const SMOKE_TEST_SCRIPT = `import bpy

version = ".".join(str(part) for part in bpy.app.version)
print(f"PhySynth Blender runtime verified: {version}")
`;

export class RuntimeTestRunner {
  private status: RuntimeTestStatus = {
    state: "IDLE",
    jobId: null,
    progressMessage: "Runtime verification has not run.",
    lastEvent: null,
    error: null,
    startedAt: null,
    finishedAt: null,
  };
  private child: ChildProcess | null = null;
  private activeLogsDirectory: string | null = null;
  private cancellationRequested = false;

  public constructor(private readonly options: RuntimeTestRunnerOptions) {}

  public currentStatus(): RuntimeTestStatus {
    return this.status;
  }

  public logsDirectory(): string | null {
    return this.activeLogsDirectory;
  }

  public async run(
    installation: BlenderInstallation | null,
  ): Promise<RuntimeTestStatus> {
    if (this.child !== null) return this.status;
    if (installation === null) {
      return this.update({
        ...this.status,
        state: "FAILED",
        progressMessage: "Blender must be detected before runtime verification.",
        error: "No verified Blender executable is available.",
        finishedAt: new Date().toISOString(),
      });
    }

    const jobId = `runtime_${randomUUID()}`;
    const jobDirectory = join(this.options.jobsRoot, jobId);
    const scriptPath = join(jobDirectory, "smoke_test.py");
    const jobPath = join(jobDirectory, "job.json");
    this.activeLogsDirectory = jobDirectory;
    this.cancellationRequested = false;
    this.update({
      state: "PREPARING",
      jobId,
      progressMessage: "Preparing Blender runtime verification…",
      lastEvent: null,
      error: null,
      startedAt: new Date().toISOString(),
      finishedAt: null,
    });

    try {
      await mkdir(jobDirectory, { recursive: true });
      await writeFile(scriptPath, SMOKE_TEST_SCRIPT, "utf8");
      const envelope: BlenderJobEnvelope = {
        protocol_version: BLENDER_PROTOCOL_VERSION,
        job_id: jobId,
        pair_id: "runtime_verification",
        operation: "VERIFY_RUNTIME",
        script_path: scriptPath,
        staging_directory: jobDirectory,
        dataset_seed: 0,
        pair_seed: 0,
        experiment_config: {},
      };
      await writeFile(jobPath, `${JSON.stringify(envelope, null, 2)}\n`, "utf8");
      return await this.spawnAndWait(
        installation.executablePath,
        jobId,
        jobPath,
        jobDirectory,
      );
    } catch (error) {
      return this.fail(
        error instanceof Error ? error.message : "Unknown preparation failure",
      );
    }
  }

  private spawnAndWait(
    executable: string,
    jobId: string,
    jobPath: string,
    jobDirectory: string,
  ): Promise<RuntimeTestStatus> {
    return new Promise((resolve) => {
      const stdoutLog = createWriteStream(join(jobDirectory, "stdout.log"), {
        flags: "a",
      });
      const stderrLog = createWriteStream(join(jobDirectory, "stderr.log"), {
        flags: "a",
      });
      const eventLog = createWriteStream(join(jobDirectory, "events.jsonl"), {
        flags: "a",
      });
      const stdoutLines = new LineBuffer();
      const stderrLines = new LineBuffer();
      let stderrTail = "";
      let completed = false;

      const child = spawn(
        executable,
        [...blenderInvocationArguments(this.options.bootstrapPath, jobPath)],
        {
          shell: false,
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      this.child = child;
      this.update({
        ...this.status,
        state: "RUNNING",
        progressMessage: "Blender is verifying its Python runtime…",
      });

      const processLine = (line: string): void => {
        const parsed = parseBlenderOutputLine(line, jobId);
        if (parsed.kind === "EVENT") {
          eventLog.write(`${JSON.stringify(parsed.event)}\n`);
          this.handleEvent(parsed.event);
        } else if (parsed.kind === "MALFORMED_EVENT") {
          eventLog.write(
            `${JSON.stringify({ type: "MALFORMED_EVENT", line })}\n`,
          );
        }
      };

      child.stdout.on("data", (chunk: Buffer) => {
        stdoutLog.write(chunk);
        for (const line of stdoutLines.push(chunk.toString("utf8"))) {
          processLine(line);
        }
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderrLog.write(chunk);
        stderrTail = `${stderrTail}${chunk.toString("utf8")}`.slice(-8_192);
        for (const line of stderrLines.push(chunk.toString("utf8"))) {
          processLine(line);
        }
      });
      child.once("error", (error) => {
        if (completed) return;
        completed = true;
        this.child = null;
        this.closeLogs(stdoutLog, stderrLog, eventLog);
        resolve(this.fail(`Blender failed to start: ${error.message}`));
      });
      child.once("close", (exitCode, signal) => {
        if (completed) return;
        completed = true;
        const stdoutRemainder = stdoutLines.flush();
        const stderrRemainder = stderrLines.flush();
        if (stdoutRemainder !== null) processLine(stdoutRemainder);
        if (stderrRemainder !== null) processLine(stderrRemainder);
        this.child = null;
        this.closeLogs(stdoutLog, stderrLog, eventLog);

        if (this.cancellationRequested) {
          resolve(
            this.update({
              ...this.status,
              state: "CANCELLED",
              progressMessage: "Runtime verification was cancelled.",
              error: null,
              finishedAt: new Date().toISOString(),
            }),
          );
        } else if (exitCode === 0 && this.status.lastEvent === "VALIDATION_COMPLETE") {
          resolve(
            this.update({
              ...this.status,
              state: "SUCCEEDED",
              progressMessage: "Blender runtime verification succeeded.",
              error: null,
              finishedAt: new Date().toISOString(),
            }),
          );
        } else {
          const details = [
            `Blender exited with code ${String(exitCode)}${signal === null ? "" : ` (${signal})`}.`,
            stderrTail.trim(),
          ]
            .filter(Boolean)
            .join("\n");
          resolve(this.fail(details));
        }
      });
    });
  }

  public cancel(): RuntimeTestStatus {
    if (this.child === null) return this.status;
    this.cancellationRequested = true;
    this.child.kill();
    const child = this.child;
    setTimeout(() => {
      if (this.child === child && child.exitCode === null) child.kill("SIGKILL");
    }, 5_000).unref();
    return this.update({
      ...this.status,
      progressMessage: "Cancelling Blender runtime verification…",
    });
  }

  private handleEvent(event: BlenderEvent): void {
    const messages: Partial<Record<BlenderEvent["type"], string>> = {
      RUNTIME_READY: "Blender Python runtime is ready.",
      VALIDATION_COMPLETE: "Smoke-test script completed.",
      WARNING: "Blender reported a warning.",
      ERROR: "Blender reported an error.",
    };
    this.update({
      ...this.status,
      lastEvent: event.type,
      progressMessage: messages[event.type] ?? event.type.replaceAll("_", " "),
      error: event.type === "ERROR" ? event.message : this.status.error,
    });
  }

  private fail(message: string): RuntimeTestStatus {
    return this.update({
      ...this.status,
      state: "FAILED",
      progressMessage: "Blender runtime verification failed.",
      error: message,
      finishedAt: new Date().toISOString(),
    });
  }

  private update(status: RuntimeTestStatus): RuntimeTestStatus {
    this.status = status;
    for (const window of this.options.windows()) {
      if (!window.isDestroyed()) {
        window.webContents.send(
          DESKTOP_IPC_CHANNELS.runtimeTestChanged,
          this.status,
        );
      }
    }
    return this.status;
  }

  private closeLogs(...streams: readonly WriteStream[]): void {
    for (const stream of streams) stream.end();
  }
}
