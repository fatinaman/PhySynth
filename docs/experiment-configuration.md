# Experiment Configuration

Experiment files use schema version `1.0` and the recommended extension
`.physynth.json`. The main process validates them before save, after load, and
again before a dataset run.

The contract contains experiment identity, dataset name/pair count/seed,
valid-invalid balance, a discriminated source, video settings, violation timing,
annotation IDs, pair-level splits, render settings, execution concurrency, and
the output root.

Source variants are `CUSTOM_SCRIPT` and `BUILT_IN_TEMPLATE`. Custom sources
carry immutable source text, identity, and SHA-256; persistence verifies the
hash. M4's **Use in Experiment** action atomically replaces only the source
discriminant with the editor's current document. Existing M5 serialization and
main-process validation remain unchanged.

Timing variants are:

- `EXPLICIT_FRAMES`: `1 <= start <= end <= totalFrames`.
- `RANDOM_RANGE`: every possible start/duration combination must fit.
- `TEMPORAL_RATIO`: `0 < min <= max <= 100`.

Dataset balance and temporal ratio are independent. Dataset balance and
train/validation/test splits must each sum to 100.

Save writes a sibling `.tmp` file and renames it. The renderer receives only
validated configurations and has no generic filesystem API.

Real generation accepts version 1.0.0 of RANDOM_COLLISION, ELASTIC_COLLISION,
INELASTIC_COLLISION, MOMENTUM_TRANSFER, HEAD_ON_COLLISION,
PENDULUM_WRECKING_BALL, TOWER_STABILITY, NEWTONS_CRADLE, and
DOMINO_CHAIN_REACTION, paired with
TEMPORAL_CAUSAL / EFFECT_BEFORE_CAUSE. The Templates page installs any
supported source configuration. `CUSTOM_SCRIPT` remains fully supported for M4
editing, validation, persistence, and future configuration, but is rejected by
the real annotation-aware worker with a clear error.
