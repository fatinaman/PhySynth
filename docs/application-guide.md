# Application guide

PhySynth 0.17 provides a complete UI for every visible workspace. Nine production
physics templates create deterministic correct/incorrect video pairs with an
effect-before-cause temporal violation.

## First run

1. Open **Settings** or **Dashboard**.
2. Confirm Blender is detected. Use **Choose blender.exe** when automatic
   discovery does not find it.
3. Run **Verify runtime**. Generation remains disabled for unsupported or
   unavailable Blender installations.

## Generate a real dataset

1. Open **Templates** and choose a collision preset or a multi-object scene:
   Pendulum Wrecking Ball, Tower Stability, Newton's Cradle, or Domino Chain Reaction.
2. In **Generator**, set the dataset name, pair count, frame count, seed, and
   output folder. Use **Configure details** for FPS, resolution, render settings,
   split percentages, timing, and all other experiment fields.
3. Resolve every configuration issue shown by the Generator.
4. Select **Run Real Dataset**. The same run is visible in **Job Queue**, where
   it can be cancelled and its logs opened.
5. A pair is published only after media and canonical annotations validate.
6. Open the published root in **Dataset Browser** to filter, validate, and inspect
   synchronized video/frame views, temporal events, causal relationships,
   bounding boxes, object metadata, and raw canonical annotations.

For a quick smoke run, use 1-2 pairs, 48 frames, 320x240, 24 FPS, EEVEE, and four
samples. High resolutions and large pair counts can take substantially longer.

## Workspace reference

- **Dashboard:** Blender health, runtime verification, live run metrics, and
  shortcuts to generation or browsing.
- **Generator:** readiness checks, quick experiment controls, output selection,
  real generation, contract testing, and current-run progress.
- **Templates:** nine production rigid-body and causal distributions with complete
  paired-media, annotation, reproducibility, and publication contracts.
- **Custom Script:** Monaco Python editing, native load/save, SHA-256 identity,
  Blender validation, cancellation, and complete logs.
- **Experiment Config:** full validated and serializable experiment editor.
- **Annotations:** focused violation timing and canonical annotation selection.
- **Job Queue:** worker selection, progress, pair states, cancellation, failure
  testing, and logs.
- **Dataset Browser:** read-only dataset, pair, video, frame, temporal, and
  annotation inspection.
- **Settings:** persisted Blender selection, retry detection, runtime testing,
  logs, and application information.

## Contract test versus real generation

**Real Blender - selected physics template** produces playable media. **Contract Test**
is a fast developer check whose placeholder MP4/PNG files are intentionally not
playable. Custom scripts can be associated with experiments and validated, but
are not accepted by the real annotation-aware generator.

## Security

The renderer remains sandboxed and receives only purpose-specific operations
through the preload bridge. It cannot access arbitrary files, processes, or
shell commands. Custom Blender scripts execute native Python with the current
user's permissions and are not sandboxed; only use scripts you trust.
