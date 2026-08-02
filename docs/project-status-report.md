# PhySynth Project Status

**Version:** 0.17.0
**Completed:** M0-M17
**Next:** soft-body, fluid, granular, and richer causal-chain engines

## Current capabilities

- Secure Electron/React/TypeScript desktop shell.
- Blender discovery, compatibility policy, native selection, and persistence.
- Controlled Blender runtime smoke test with structured events and logs.
- Local Monaco Python editor with built-in example, reset, native `.py`
  load/save, SHA-256, and a persistent native-code warning.
- Blender-backed custom-script validation with cancellation, bounded live
  output, full on-disk logs, and structured success criteria.
- Direct association of the current script identity, source, and SHA-256 with
  an experiment's `CUSTOM_SCRIPT` source.
- Strict versioned experiment configuration with native atomic save/load.
- Live field validation for video, timing, ratios, splits, annotations and
  output.
- Deterministic pair seeds and order-independent pair-level splitting.
- Canonical dataset metadata, annotations, taxonomy, pair records, manifest,
  split files, frames, staging, validation, and atomic pair publication.
- Sequential dataset run and pair queue with progress, cancellation, logging,
  and injected-failure testing.
- Selectable dummy contract worker and real Blender physics-template worker.
- Nine deterministic templates: five collision distributions plus Pendulum
  Wrecking Ball, Tower Stability, Newton's Cradle, and Domino Chain Reaction;
  all produce real PNG/H.264 media,
  effect-before-collision labels, stable IDs, transforms, velocities, boxes,
  and tracks.

- Read-only dataset browsing, synchronized pair/frame inspection, temporal review,
  canonical annotation inspection, filtering, and validation.
- Every visible workspace is functional: Generator, Templates, Annotations, and
  Settings compose the existing secure services without exposing generic APIs.
- Native Intel and Apple Silicon DMG build automation on GitHub Actions.
- Default-on GPU acceleration with Eevee sampling, Cycles OptiX/CUDA/HIP/Metal/oneAPI selection, NVENC, CPU fallback, and effective runtime metadata.

## Security boundary

Electron retains `contextIsolation: true`, `nodeIntegration: false`,
`sandbox: true`, and `webSecurity: true`. The preload exposes only named
operations for app info, Blender discovery/runtime verification, script
dialogs/validation, experiment dialogs, and dataset test runs. There is no
generic filesystem, shell, path, or process API. Script size is enforced again
in the main process. Custom scripts are not sandboxed: Blender runs them as
native Python with the current user's permissions.

## Test status

`npm.cmd run check` covers strict TypeScript, unit/security tests, and all three
production bundles. Dedicated integrations are:

```powershell
npm.cmd run test:blender
npm.cmd run test:script-validation
npm.cmd run test:dataset
npm.cmd run test:dataset-failure
npm.cmd run test:real-collision
npm.cmd run test:real-collision-failure
```

## Important limitations

- Actual worker concurrency remains one.
- Automatic crash recovery is not implemented; run metadata is diagnostic.
- MP4 validation does not yet decode/probe stream metadata.
- A public license is not selected.

## Next architectural batch

Expand the formally contracted physics generator catalog and export formats; add
interrupted-run recovery, tested parallelism, and trusted code signing.
