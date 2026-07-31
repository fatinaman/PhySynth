import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream } from "node:fs";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";
import type { BlenderInstallation } from "../../../../../packages/contracts/src/domain.js";
import {
  BLENDER_PROTOCOL_VERSION,
  type BlenderJobEnvelope,
} from "../../../../../packages/contracts/src/protocol.js";
import type { PairScenarioConfig } from "../../../../../packages/contracts/src/generator.js";
import {
  blenderInvocationArguments,
  LineBuffer,
  parseBlenderOutputLine,
} from "../blender/process-protocol.js";
import { atomicWriteJson } from "../datasets/atomic-files.js";

const ffmpegPackagePath = createRequire(import.meta.url)("ffmpeg-static") as
  | string
  | null;

export function resolvePackagedExecutablePath(
  candidate: string | null,
): string | null {
  if (candidate === null) return null;
  return candidate.replace(
    /([\\/])app\.asar([\\/])/,
    "$1app.asar.unpacked$2",
  );
}

const ffmpegPath = resolvePackagedExecutablePath(ffmpegPackagePath);

export type VideoEncoder = "h264_nvenc" | "libx264";

export interface VideoEncodingResult {
  readonly requestedGpu: boolean;
  readonly encoder: VideoEncoder;
  readonly hardwareAccelerated: boolean;
  readonly fallbackReason: string | null;
}

export function preferredVideoEncoder(
  useGpu: boolean,
  nvencAvailable: boolean,
): VideoEncoder {
  return useGpu && nvencAvailable ? "h264_nvenc" : "libx264";
}
export interface BlenderPairProgress {
  readonly phase:
    | "CORRECT"
    | "INCORRECT"
    | "FRAMES"
    | "ANNOTATION";
  readonly frame?: number;
  readonly total?: number;
}

interface BlenderPairRunnerOptions {
  readonly bootstrapPath: string;
  readonly generatorSourcePath: string;
  readonly installation: () => BlenderInstallation | null;
}

export class BlenderPairRunner {
  private child: ChildProcess | null = null;
  private cancellationRequested = false;

  public constructor(private readonly options: BlenderPairRunnerOptions) {}

  public cancel(): void {
    if (this.child === null) return;
    this.cancellationRequested = true;
    const child = this.child;
    child.kill();
    setTimeout(() => {
      if (this.child === child && child.exitCode === null) child.kill("SIGKILL");
    }, 5_000).unref();
  }

  public async run(options: {
    readonly scenario: PairScenarioConfig;
    readonly stagingDirectory: string;
    readonly datasetId: string;
    readonly datasetSeed: number;
    readonly experimentId: string;
    readonly applicationVersion: string;
    readonly split: string;
    readonly generatedAt: string;
    readonly onProgress?: (progress: BlenderPairProgress) => void;
  }): Promise<void> {
    if (this.child !== null) throw new Error("A Blender pair is already running.");
    const installation = this.options.installation();
    if (installation === null) {
      throw new Error("A verified Blender installation is required for real generation.");
    }
    this.cancellationRequested = false;
    await mkdir(options.stagingDirectory, { recursive: true });
    const scenarioPath = join(options.stagingDirectory, "scenario.json");
    const jobPath = join(options.stagingDirectory, "job.json");
    await atomicWriteJson(scenarioPath, options.scenario);
    await atomicWriteJson(join(options.stagingDirectory, "parameters.json"), options.scenario);
    await copyFile(
      this.options.generatorSourcePath,
      join(options.stagingDirectory, "script.py"),
    );
    const job: BlenderJobEnvelope = {
      protocol_version: BLENDER_PROTOCOL_VERSION,
      job_id: `generate_${options.scenario.pair_id}`,
      pair_id: options.scenario.pair_id,
      operation: "GENERATE_PAIR",
      script_path: scenarioPath,
      staging_directory: options.stagingDirectory,
      dataset_seed: options.datasetSeed,
      pair_seed: options.scenario.pair_seed,
      experiment_config: {
        dataset_id: options.datasetId,
        experiment_id: options.experimentId,
        application_version: options.applicationVersion,
        split: options.split,
        generated_at: options.generatedAt,
      },
    };
    await atomicWriteJson(jobPath, job);
    await this.spawnAndWait(
      installation.executablePath,
      job,
      jobPath,
      options.stagingDirectory,
      options.onProgress,
    );
    const nvencAvailable = options.scenario.render.use_gpu
      ? await this.hasNvencEncoder()
      : false;
    if (this.cancellationRequested) throw new Error("CANCELLED");
    const encoder = preferredVideoEncoder(
      options.scenario.render.use_gpu,
      nvencAvailable,
    );
    let correctEncoding = await this.encodeVideo(
      options.stagingDirectory,
      "correct",
      options.scenario.fps,
      encoder,
      options.scenario.render.use_gpu,
    );
    let incorrectEncoding = await this.encodeVideo(
      options.stagingDirectory,
      "incorrect",
      options.scenario.fps,
      encoder,
      options.scenario.render.use_gpu,
    );
    if (correctEncoding.encoder !== incorrectEncoding.encoder) {
      const fallbackReason = [
        correctEncoding.fallbackReason,
        incorrectEncoding.fallbackReason,
      ].filter((value): value is string => value !== null).join(" ");
      await this.runEncoder(options.stagingDirectory, "correct", options.scenario.fps, "libx264");
      await this.runEncoder(options.stagingDirectory, "incorrect", options.scenario.fps, "libx264");
      const consistentFallback: VideoEncodingResult = {
        requestedGpu: options.scenario.render.use_gpu,
        encoder: "libx264",
        hardwareAccelerated: false,
        fallbackReason: fallbackReason || "NVENC could not encode both pair variants consistently.",
      };
      correctEncoding = consistentFallback;
      incorrectEncoding = consistentFallback;
    }
    await atomicWriteJson(join(options.stagingDirectory, "encoding.json"), {
      correct: correctEncoding,
      incorrect: incorrectEncoding,
    });
    await this.recordEncoding(options.stagingDirectory, "correct", correctEncoding);
    await this.recordEncoding(options.stagingDirectory, "incorrect", incorrectEncoding);
  }

  private hasNvencEncoder(): Promise<boolean> {
    if (ffmpegPath === null) return Promise.resolve(false);
    return new Promise((resolve) => {
      const child = spawn(
        ffmpegPath,
        ["-hide_banner", "-encoders"],
        { shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
      );
      this.child = child;
      let output = "";
      const collect = (chunk: Buffer): void => {
        output = `${output}${chunk.toString("utf8")}`.slice(-512_000);
      };
      child.stdout.on("data", collect);
      child.stderr.on("data", collect);
      child.once("error", () => {
        this.child = null;
        resolve(false);
      });
      child.once("close", (code) => {
        this.child = null;
        resolve(code === 0 && /\bh264_nvenc\b/.test(output));
      });
    });
  }

  private async encodeVideo(
    stagingDirectory: string,
    variant: "correct" | "incorrect",
    fps: number,
    preferred: VideoEncoder,
    requestedGpu: boolean,
  ): Promise<VideoEncodingResult> {
    if (ffmpegPath === null) {
      throw new Error("The bundled FFmpeg executable is unavailable.");
    }
    if (preferred === "h264_nvenc") {
      try {
        await this.runEncoder(stagingDirectory, variant, fps, "h264_nvenc");
        return {
          requestedGpu,
          encoder: "h264_nvenc",
          hardwareAccelerated: true,
          fallbackReason: null,
        };
      } catch (error) {
        if (this.cancellationRequested) throw error;
        const fallbackReason = error instanceof Error ? error.message : "NVENC failed.";
        await this.runEncoder(stagingDirectory, variant, fps, "libx264");
        return {
          requestedGpu,
          encoder: "libx264",
          hardwareAccelerated: false,
          fallbackReason,
        };
      }
    }
    await this.runEncoder(stagingDirectory, variant, fps, "libx264");
    return {
      requestedGpu,
      encoder: "libx264",
      hardwareAccelerated: false,
      fallbackReason: requestedGpu ? "NVENC is unavailable in the bundled FFmpeg build." : null,
    };
  }

  private runEncoder(
    stagingDirectory: string,
    variant: "correct" | "incorrect",
    fps: number,
    encoder: VideoEncoder,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const directory = join(stagingDirectory, variant);
      const codecArguments =
        encoder === "h264_nvenc"
          ? ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "23", "-b:v", "0"]
          : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23"];
      const child = spawn(
        ffmpegPath!,
        [
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-framerate",
          String(fps),
          "-i",
          join(directory, "frames", "frame_%06d.png"),
          ...codecArguments,
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          join(directory, "video.mp4"),
        ],
        { shell: false, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] },
      );
      this.child = child;
      let errorOutput = "";
      child.stderr.on("data", (chunk: Buffer) => {
        errorOutput = `${errorOutput}${chunk.toString("utf8")}`.slice(-8_000);
      });
      child.once("error", (error) => {
        this.child = null;
        reject(new Error(`${encoder} failed to start: ${error.message}`));
      });
      child.once("close", (code) => {
        this.child = null;
        if (this.cancellationRequested) reject(new Error("CANCELLED"));
        else if (code === 0) resolve();
        else reject(new Error(`${encoder} encoding failed: ${errorOutput.trim()}`));
      });
    });
  }

  private async recordEncoding(
    stagingDirectory: string,
    variant: "correct" | "incorrect",
    encoding: VideoEncodingResult,
  ): Promise<void> {
    const path = join(stagingDirectory, variant, "annotation.json");
    const annotation = JSON.parse(await readFile(path, "utf8")) as {
      render: Record<string, unknown>;
      reproducibility: Record<string, unknown> & {
        render_parameters?: Record<string, unknown>;
      };
    };
    await atomicWriteJson(path, {
      ...annotation,
      render: {
        ...annotation.render,
        video_encoder: encoding.encoder,
        video_hardware_accelerated: encoding.hardwareAccelerated,
      },
      reproducibility: {
        ...annotation.reproducibility,
        render_parameters: {
          ...(annotation.reproducibility.render_parameters ?? {}),
          video_encoding: encoding,
        },
      },
    });
  }
  private spawnAndWait(
    executable: string,
    job: BlenderJobEnvelope,
    jobPath: string,
    directory: string,
    onProgress?: (progress: BlenderPairProgress) => void,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const stdout = createWriteStream(join(directory, "stdout.log"));
      const stderr = createWriteStream(join(directory, "stderr.log"));
      const events = createWriteStream(join(directory, "events.jsonl"));
      const outLines = new LineBuffer();
      const errorLines = new LineBuffer();
      let stderrTail = "";
      let validationComplete = false;
      let activeVariant: "correct" | "incorrect" | null = null;
      let settled = false;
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
      const processLine = (line: string): void => {
        const parsed = parseBlenderOutputLine(line, job.job_id);
        if (parsed.kind !== "EVENT") return;
        events.write(`${JSON.stringify(parsed.event)}\n`);
        if (parsed.event.type === "VARIANT_STARTED") {
          activeVariant = parsed.event.variant;
          onProgress?.({
            phase: activeVariant === "correct" ? "CORRECT" : "INCORRECT",
          });
        } else if (parsed.event.type === "FRAME_PROGRESS") {
          onProgress?.({
            phase: "FRAMES",
            frame: parsed.event.frame,
            total: parsed.event.total,
          });
        } else if (parsed.event.type === "ANNOTATION_COMPLETE") {
          onProgress?.({ phase: "ANNOTATION" });
        } else if (parsed.event.type === "VALIDATION_COMPLETE") {
          validationComplete = true;
        }
      };
      child.stdout.on("data", (chunk: Buffer) => {
        stdout.write(chunk);
        for (const line of outLines.push(chunk.toString("utf8"))) processLine(line);
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr.write(chunk);
        stderrTail = `${stderrTail}${chunk.toString("utf8")}`.slice(-20_000);
        for (const line of errorLines.push(chunk.toString("utf8"))) processLine(line);
      });
      child.once("error", (error) => {
        if (settled) return;
        settled = true;
        this.child = null;
        stdout.end();
        stderr.end();
        events.end();
        reject(new Error(`Blender failed to start: ${error.message}`));
      });
      child.once("close", (code, signal) => {
        if (settled) return;
        settled = true;
        const remainder = outLines.flush();
        if (remainder !== null) processLine(remainder);
        this.child = null;
        stdout.end();
        stderr.end();
        events.end();
        if (this.cancellationRequested) {
          reject(new Error("CANCELLED"));
        } else if (code === 0 && validationComplete) {
          resolve();
        } else {
          reject(
            new Error(
              `Blender pair generation failed with code ${String(code)}${
                signal === null ? "" : ` (${signal})`
              }. ${stderrTail.trim()}`,
            ),
          );
        }
      });
    });
  }
}
