import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createWriteStream, type WriteStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { BrowserWindow } from "electron";
import type { BlenderInstallation } from "../../../../../packages/contracts/src/domain.js";
import {
  BLENDER_PROTOCOL_VERSION,
  type BlenderEvent,
  type BlenderJobEnvelope,
} from "../../../../../packages/contracts/src/protocol.js";
import type {
  ScriptOutputLine,
  ScriptValidationRequest,
  ScriptValidationState,
  ScriptValidationStatus,
} from "../../../../../packages/contracts/src/script.js";
import { DESKTOP_IPC_CHANNELS } from "../../shared/desktop-api.js";
import {
  blenderInvocationArguments,
  LineBuffer,
  parseBlenderOutputLine,
} from "../blender/process-protocol.js";
import { assertScriptValidationTransition } from "./script-validation-state.js";
import { hashScriptSource } from "./script-utils.js";

interface ScriptValidationServiceOptions {
  readonly jobsRoot: string;
  readonly bootstrapPath: string;
  readonly windows: () => readonly BrowserWindow[];
  readonly installation: () => BlenderInstallation | null;
}

const MAX_RECENT_LINES = 80;
const MAX_LINE_LENGTH = 2_000;

export class ScriptValidationService {
  private status: ScriptValidationStatus = {
    state: "IDLE",
    jobId: null,
    progressMessage: "Script validation has not run.",
    lastEvent: null,
    error: null,
    recentOutput: [],
    scriptSha256: null,
    startedAt: null,
    finishedAt: null,
  };
  private child: ChildProcess | null = null;
  private cancellationRequested = false;
  private activeLogsDirectory: string | null = null;

  public constructor(private readonly options: ScriptValidationServiceOptions) {}

  public current(): ScriptValidationStatus {
    return this.status;
  }

  public logsDirectory(): string | null {
    return this.activeLogsDirectory;
  }

  public async validate(value: unknown): Promise<ScriptValidationStatus> {
    if (this.child !== null) return this.status;
    if (
      typeof value !== "object" ||
      value === null ||
      !("scriptId" in value) ||
      typeof value.scriptId !== "string" ||
      !("name" in value) ||
      typeof value.name !== "string" ||
      !("source" in value)
    ) {
      return this.failFromCurrent("Script validation request is invalid.");
    }
    const request = value as ScriptValidationRequest;
    const hash = hashScriptSource(request.source);
    if (!hash.ok) return this.failFromCurrent(hash.message);
    const installation = this.options.installation();
    if (installation === null) {
      return this.failFromCurrent(
        "A verified Blender executable is required for script validation.",
      );
    }

    const jobId = `validation_${randomUUID()}`;
    const jobDirectory = join(this.options.jobsRoot, jobId);
    const scriptPath = join(jobDirectory, "script.py");
    const jobPath = join(jobDirectory, "job.json");
    this.activeLogsDirectory = jobDirectory;
    this.cancellationRequested = false;
    this.transition("PREPARING", {
      jobId,
      progressMessage: "Preparing Blender script validation…",
      lastEvent: null,
      error: null,
      recentOutput: [],
      scriptSha256: hash.sha256,
      startedAt: new Date().toISOString(),
      finishedAt: null,
    });

    try {
      await mkdir(jobDirectory, { recursive: true });
      await writeFile(scriptPath, request.source, "utf8");
      const envelope: BlenderJobEnvelope = {
        protocol_version: BLENDER_PROTOCOL_VERSION,
        job_id: jobId,
        pair_id: "script_validation",
        operation: "VALIDATE_SCRIPT",
        script_path: scriptPath,
        staging_directory: jobDirectory,
        dataset_seed: 0,
        pair_seed: 0,
        experiment_config: {
          script_id: request.scriptId,
          script_name: request.name,
          script_sha256: hash.sha256,
        },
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
        error instanceof Error ? error.message : "Script preparation failed.",
      );
    }
  }

  public cancel(): ScriptValidationStatus {
    if (this.child === null) return this.status;
    this.cancellationRequested = true;
    this.status = {
      ...this.status,
      progressMessage: "Cancelling script validation…",
    };
    this.emit();
    const child = this.child;
    child.kill();
    setTimeout(() => {
      if (this.child === child && child.exitCode === null) child.kill("SIGKILL");
    }, 5_000).unref();
    return this.status;
  }

  private spawnAndWait(
    executable: string,
    jobId: string,
    jobPath: string,
    jobDirectory: string,
  ): Promise<ScriptValidationStatus> {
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
      let settled = false;
      let validationComplete = false;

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
      this.transition("RUNNING", {
        progressMessage: "Blender is executing the custom script…",
      });

      const processLine = (
        line: string,
        stream: ScriptOutputLine["stream"],
      ): void => {
        const parsed = parseBlenderOutputLine(line, jobId);
        if (parsed.kind === "EVENT") {
          eventLog.write(`${JSON.stringify(parsed.event)}\n`);
          if (parsed.event.type === "VALIDATION_COMPLETE") {
            validationComplete = true;
          }
          this.handleEvent(parsed.event);
        } else if (parsed.kind === "MALFORMED_EVENT") {
          eventLog.write(
            `${JSON.stringify({ type: "MALFORMED_EVENT", line })}\n`,
          );
          this.addRecent("PROTOCOL", `Malformed event retained: ${line}`);
        } else {
          this.addRecent(stream, line);
        }
      };

      child.stdout.on("data", (chunk: Buffer) => {
        stdoutLog.write(chunk);
        for (const line of stdoutLines.push(chunk.toString("utf8"))) {
          processLine(line, "STDOUT");
        }
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderrLog.write(chunk);
        stderrTail = `${stderrTail}${chunk.toString("utf8")}`.slice(-12_000);
        for (const line of stderrLines.push(chunk.toString("utf8"))) {
          processLine(line, "STDERR");
        }
      });
      child.once("error", (error) => {
        if (settled) return;
        settled = true;
        this.child = null;
        this.closeLogs(stdoutLog, stderrLog, eventLog);
        resolve(this.fail(`Blender failed to start: ${error.message}`));
      });
      child.once("close", (exitCode, signal) => {
        if (settled) return;
        settled = true;
        const stdoutRemainder = stdoutLines.flush();
        const stderrRemainder = stderrLines.flush();
        if (stdoutRemainder !== null) processLine(stdoutRemainder, "STDOUT");
        if (stderrRemainder !== null) processLine(stderrRemainder, "STDERR");
        this.child = null;
        this.closeLogs(stdoutLog, stderrLog, eventLog);
        if (this.cancellationRequested) {
          this.transition("CANCELLED", {
            progressMessage: "Script validation was cancelled.",
            error: null,
            finishedAt: new Date().toISOString(),
          });
          resolve(this.status);
        } else if (exitCode === 0 && validationComplete) {
          this.transition("SUCCEEDED", {
            progressMessage: "Blender script validation succeeded.",
            error: null,
            finishedAt: new Date().toISOString(),
          });
          resolve(this.status);
        } else {
          const details = [
            `Blender exited with code ${String(exitCode)}${signal === null ? "" : ` (${signal})`}.`,
            this.status.error,
            stderrTail.trim(),
          ]
            .filter((entry): entry is string => Boolean(entry))
            .join("\n");
          resolve(this.fail(details));
        }
      });
    });
  }

  private handleEvent(event: BlenderEvent): void {
    this.status = {
      ...this.status,
      lastEvent: event.type,
      progressMessage:
        event.type === "RUNTIME_READY"
          ? "Blender Python runtime is ready."
          : event.type === "VALIDATION_COMPLETE"
            ? "Script completed; waiting for Blender exit."
            : event.type.replaceAll("_", " "),
      error:
        event.type === "ERROR"
          ? [event.message, event.details].filter(Boolean).join("\n")
          : this.status.error,
    };
    this.emit();
  }

  private addRecent(
    stream: ScriptOutputLine["stream"],
    line: string,
  ): void {
    if (line === "") return;
    const recentOutput = [
      ...this.status.recentOutput,
      { stream, line: line.slice(0, MAX_LINE_LENGTH) },
    ].slice(-MAX_RECENT_LINES);
    this.status = { ...this.status, recentOutput };
    this.emit();
  }

  private failFromCurrent(message: string): ScriptValidationStatus {
    const nextState =
      this.status.state === "PREPARING" || this.status.state === "RUNNING"
        ? "FAILED"
        : "PREPARING";
    if (nextState === "PREPARING") {
      this.transition("PREPARING", {
        jobId: null,
        progressMessage: "Validating request…",
        error: null,
        recentOutput: [],
        scriptSha256: null,
        startedAt: new Date().toISOString(),
        finishedAt: null,
      });
    }
    return this.fail(message);
  }

  private fail(message: string): ScriptValidationStatus {
    this.transition("FAILED", {
      progressMessage: "Blender script validation failed.",
      error: message,
      finishedAt: new Date().toISOString(),
    });
    return this.status;
  }

  private transition(
    state: ScriptValidationState,
    patch: Partial<Omit<ScriptValidationStatus, "state">>,
  ): void {
    assertScriptValidationTransition(this.status.state, state);
    this.status = { ...this.status, ...patch, state };
    this.emit();
  }

  private emit(): void {
    for (const window of this.options.windows()) {
      if (!window.isDestroyed()) {
        window.webContents.send(
          DESKTOP_IPC_CHANNELS.scriptValidationChanged,
          this.status,
        );
      }
    }
  }

  private closeLogs(...streams: readonly WriteStream[]): void {
    for (const stream of streams) stream.end();
  }
}
