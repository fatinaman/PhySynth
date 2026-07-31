# Blender Runtime Runner

M3 proves the Electron-to-Blender runtime path. M4 reuses the same invocation
contract for explicit custom-script validation. Neither operation performs
dataset generation.

## Job directory

```text
<userData>/temp/jobs/runtime_<uuid>/
  job.json
  smoke_test.py
  stdout.log
  stderr.log
  events.jsonl
```

The renderer cannot choose these paths or provide script content.

M4 validation creates:

```text
<userData>/temp/jobs/validation_<uuid>/
  job.json
  script.py
  stdout.log
  stderr.log
  events.jsonl
```

The renderer supplies source only through the dedicated validation request. The
main process validates its type and 1 MiB UTF-8 limit before writing the job.

## Lifecycle

```text
IDLE -> PREPARING -> RUNNING -> SUCCEEDED | FAILED | CANCELLED
```

Only one runtime test can run at a time. Dashboard updates use an allow-listed
IPC subscription whose preload API returns an unsubscribe function.

Script validation has the same states independently. A validation may be
cancelled, after which graceful termination is followed by forced termination
after five seconds if required.

## Success criteria

The process must start, exit with code zero, and emit a matching
`VALIDATION_COMPLETE` event. Malformed, wrong-version, wrong-job, and unknown
structured lines are retained but cannot advance state.

Complete stdout and stderr are streamed to disk rather than React state.
Structured valid events are also written as JSON Lines. The Dashboard can ask
the main process to open the active job's logs but cannot submit a directory.

## Integration test

```bash
npm run test:blender
npm run test:script-validation
```

This uses normal discovery and the production runner against Blender in
background mode. It writes ignored artifacts beneath `temp/m3-integration/`.
The M4 integration runs a valid `bpy` script, syntax and runtime failures, and a
cancellable script against the locally discovered Blender.

M8's `BlenderPairRunner` uses the same invocation contract with
`GENERATE_PAIR`. Blender renders exact PNG frames and emits progress. The runner
then uses application-bundled FFmpeg through `spawn` with `shell: false` to
assemble broadly playable H.264/YUV420P MP4 files.

## GPU acceleration

When `render.useGpu` is enabled (the default), Cycles selects every compatible
device on the first available backend in this order: OptiX, CUDA, HIP, Metal,
oneAPI. With no compatible device it records a CPU fallback. Eevee uses the
graphics renderer and applies the requested render sample count.

The runner separately probes the bundled FFmpeg executable for `h264_nvenc`.
When available it encodes both pair variants with NVENC; a failed hardware
encode is retried with libx264 and the pair is normalized to one encoder.
Blender and FFmpeg are always launched with `spawn` and `shell: false`.
