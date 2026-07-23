# PhySynth Project Status

**Version:** 0.7.1  
**Completed:** M0–M7  
**Next:** M8 + M9 + M10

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
- Clear dummy-artifact labeling; no Blender dataset rendering.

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
```

## Important limitations

- MP4/PNG artifacts from M6/M7 are non-playable dummy fixtures.
- Actual worker concurrency remains one.
- Automatic crash recovery is not implemented; run metadata is diagnostic.
- Media decoding/validation begins with real generation.
- A public license is not selected.

## Next architectural batch

M8 should replace the dummy pair worker with deterministic randomized collision
rendering while keeping the M6 publication boundary. M9 adds causal events and
effect-before-collision. M10 adds annotation selection enforcement and initial
privileged-state CV truth.
