# PhySynth Architecture

## Current scope: M0-M13

M0–M3 established contracts, Electron, Blender discovery, and a process runner.
M4 adds the custom Blender Python workflow. M5–M7 add versioned experiment
configuration, canonical publication, reusable validation, and a sequential
queue. M8–M10 add Random Collision, Effect Before Collision, and privileged CV
ground truth.

## System context

```text
React renderer
  -> narrow typed preload API
  -> validated Electron IPC
  -> ScriptValidationService / JobManager / DatasetManager
  -> BlenderProcessManager (child_process.spawn)
  -> Blender CLI + Python bootstrap
  -> staging dataset files
  -> validation
  -> atomic publication
```

`bpy` is restricted to code executed by Blender. Neither Electron nor React may
import or emulate it.

## Repository boundaries

- `apps/desktop`: Electron main, preload, shared desktop API, and React renderer.
- `packages/contracts`: environment-neutral TypeScript domain and protocol types.
- `blender/runtime`: Blender-only Python bootstrap and structured event helper.
- `blender/templates`: future schema-driven generators.
- `schemas`: versioned JSON Schemas at persistence/trust boundaries.
- `taxonomy`: centrally configured hierarchical physics labels.
- `docs`: decisions and stable public contracts.

The contracts package must remain free of Electron, React, and Node runtime
dependencies. Main-process services will depend inward on contracts. Renderer
code will see only purpose-specific preload operations, never raw filesystem or
process APIs.

## Core services planned

- `BlenderService`: implemented in M2; coordinates saved path, PATH, OS location,
  and manual discovery, verifies with `blender --version`, and owns UI status.
- `RuntimeTestRunner`: M3's narrow process manager; uses `spawn` without a shell,
  parses structured progress, supports cancellation, and retains complete logs.
- `ScriptValidationService`: M4's main-process validation boundary; enforces the
  source limit, creates transient jobs, invokes Blender, requires a structured
  success event, and owns cancellation and logs.
- `ScriptFileService`: owns built-in content and native `.py` dialogs. Renderer
  code cannot provide an arbitrary path to read or write.
- `DatasetRunManager`: owns legal run/pair transitions, sequential execution,
  boundary cancellation, failure continuation, progress, and persisted status.
- `DatasetManager`: creates dataset roots, stages dummy pairs, validates them,
  and atomically publishes dummy or real pairs and portable indexes.
- `BlenderPairRunner`: invokes Blender with scenario JSON and assembles rendered
  PNGs into H.264 using an application-bundled static FFmpeg binary.
- `AnnotationExporter`: derives formats from canonical JSON; canonical output is
  mandatory and remains the source of truth.
- `SettingsRepository`: persists application settings outside datasets.

## Security boundary

Electron will use `contextIsolation: true`, `nodeIntegration: false`, and a
narrow preload bridge. IPC payloads are schema-validated. The renderer receives
no unrestricted filesystem, shell, or child-process primitives. Custom Blender
scripts are arbitrary native Python and must carry a persistent trust warning.

The bridge exposes application metadata, discovery operations, fixed
runtime-test and script-validation commands, native script/experiment dialogs,
and dataset-run controls. New capabilities require an explicit channel
constant, a typed method, a main-process handler, and validation appropriate to
its input. The main window additionally uses Electron sandboxing, web security,
a content security policy, denied in-app popups, and navigation guards.

## Research invariants

1. Pair variants have equal frame count, FPS, resolution, and simulation times.
2. Only the selected violation differs wherever technically possible.
3. Object identifiers are stable across frames and pair variants.
4. Annotation frame IDs map to existing one-based, zero-padded frame files.
5. Every sample records reproducibility metadata.
6. Dataset splitting occurs deterministically at pair level.
7. Canonical annotations validate before publication.
8. Failed or partial pairs remain in staging and never enter the manifest.

## Atomic publication

Each pair is written beneath a dataset-local staging directory on the same
filesystem as its final destination. After all output and semantic checks pass,
the pair directory is renamed into `samples/` and its two manifest records are
appended using a recoverable commit procedure. Dataset validation can reconcile
published pairs and the manifest after interruption. Cross-device moves are
avoided because they are not atomic.

## Versioning

Schemas and taxonomy have explicit semantic versions. Persisted records contain
their versions. Breaking schema changes require migration or a new major
version; code must not silently reinterpret old annotations.

## M1 build decision

Electron-Vite produces separate main, preload, and renderer bundles from the
single root package. This keeps development straightforward on Windows and Linux
without committing to a larger workspace tool. React navigation uses local
state in M1; a routing dependency is unnecessary until navigation requires URLs
or history.

## M2 discovery decision

Discovery and verification live entirely in Electron's main process. Renderer
requests contain no paths. Manual selection uses the native file dialog; its
result is verified before being persisted. `spawn(executable, ["--version"])`
uses no shell, captures bounded output, and has a ten-second timeout.

## M3 process decision

The renderer can start or cancel only the built-in runtime verification. The
main process writes a fixed script and versioned job envelope beneath
`userData/temp/jobs`. Blender receives the job path through individual spawn
arguments. Only complete lines with the `PHYSYNTH_EVENT ` prefix are parsed.
Exit code zero is necessary but success additionally requires a matching
`VALIDATION_COMPLETE` event.

## M4 custom-script decision

Monaco is bundled locally and runs only as an editor in the sandboxed renderer.
SHA-256 is computed through a typed main-process operation so the same byte and
size policy is used for display, file persistence, validation, and experiment
association. The main process enforces a 1 MiB UTF-8 limit.

Validation always follows React → preload → typed IPC →
`ScriptValidationService` → temporary job → Blender → Blender Python. Electron
and Node never interpret Python. Blender is spawned with `shell: false`.
Successful validation requires exit code zero and a matching
`VALIDATION_COMPLETE` event. Scripts remain arbitrary native code and are
explicitly presented as unsandboxed.

## M5–M7 decision

Experiment validation is environment-neutral and repeated in the main process.
Native dialogs are used for experiment and output paths. The M7 worker runs
exactly one pair at a time even when future concurrency is configured. It never
calls Blender and its artifacts are marked `dummy_artifacts: true`.

Dataset publication is pair-granular. Failed pairs remain staged, never enter
the manifest or split indexes, and successful published pairs are not modified
during the run. Whole-dataset validation runs before a terminal success status.

## M8–M10 decision

`PairScenarioConfig` is derived once from the deterministic pair seed and shared
by both variants. The real worker is selectable and does not replace the M7
contract-test worker. Because some supported Blender builds omit FFmpeg, the
main process invokes an application-bundled static FFmpeg binary with
`shell: false`; no media tool is exposed to the renderer.

Pair consistency and temporal evidence validate before M6 atomic publication.
Custom scripts remain validation/configuration sources but are rejected as real
annotation-aware generators until a formal generator contract exists.

## Decisions deferred

- Full interrupted-run recovery and cleanup policy: future milestone.
- JSON Schema validator selection: M5/M6.
- Public open-source license: before public release.

## M11-M13 decision

Dataset browsing is read-only and resolves media through a tokenized custom
protocol rather than renderer filesystem access. Pair and frame inspection use
canonical annotations as their source of truth. The functional Generator,
Templates, Annotations, and Settings workspaces compose existing typed services;
they do not add generic IPC, filesystem, shell, or process access.

## M15 GPU acceleration decision

`ExperimentConfig.render.useGpu` is an explicit, default-on preference. Legacy
1.0 experiment files that predate the field migrate to `true` while malformed
new configurations remain rejected by the main-process validator.

GPU selection stays inside trusted execution services. Blender Cycles probes
OptiX, CUDA, HIP, Metal, then oneAPI and records the selected backend and device;
if no suitable device exists it safely uses CPU. Eevee remains graphics-backed
and applies the configured render sample count. The main process probes the
bundled FFmpeg encoder list using `spawn` with `shell: false`, prefers NVENC when
requested and available, and retries with libx264 if hardware encoding fails.
Both variants in a pair always use the same final encoder.

The dataset worker remains serial. Concurrent Blender workers can oversubscribe
VRAM—especially on the tested 4 GiB GPU—and reduce reliability rather than
increase throughput. Runtime annotations and `encoding.json` make the effective
engine, compute backend, devices, sample count, and video encoder auditable.

## M16 physics template catalog decision

The renderer and main process consume one typed PHYSICS_TEMPLATES catalog.
Each template ID selects a deterministic parameter profile inside the same
audited Blender collision generator: shapes, initial velocities, masses,
friction, and restitution vary while media, annotations, temporal intervention,
validation, atomic publication, GPU execution, and security boundaries remain
identical. Only catalog IDs at version 1.0.0 reach real generation.

The initial expansion deliberately stays within two-body collision mechanics.
This provides distinct momentum, kinetic-energy, mass-ratio, and relative-motion
training distributions without presenting unimplemented projectile, pendulum,
fluid, or deformable-body contracts as functional templates.

## M17 multi-object and macOS decision

PairScenarioConfig now permits a bounded array of stable object IDs while
retaining the same canonical frame, event, causal relationship, validation, and
atomic publication contracts. Collision presets use the existing two-body
solver. Pendulum, tower, cradle, and domino scenes use deterministic analytical
trajectories with a controlled effect-before-cause intervention. The renderer
still receives no generic process or filesystem capability.

macOS packages are built natively per architecture in GitHub Actions: Intel on
macos-15-intel and Apple Silicon on macos-15. This avoids shipping a mismatched
FFmpeg executable. DMGs are unsigned until Developer ID and notarization
credentials are deliberately configured.
