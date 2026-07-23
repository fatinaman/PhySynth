# Reproducibility

## Pair seeds

Pair seed version 1 computes:

```text
SHA-256("physynth:pair-seed:v1:<dataset-seed>:<one-based-pair-index>")
```

The first four digest bytes are interpreted as an unsigned big-endian 32-bit
integer. The algorithm does not use JavaScript global randomness.

## Pair-safe splits

For each pair ID:

```text
SHA-256("physynth:split:v1:<dataset-seed>:<pair-id>")
```

The first unsigned 32 bits are divided by `2^32`, producing `[0,1)`. Cumulative
train and validation percentage boundaries choose the split. This is stable,
order-independent, and assigns the pair—not individual variants.

Hash assignment approximates requested percentages for small datasets rather
than forcing exact counts. This avoids input-order dependence.

## Recorded provenance

Each annotation records dataset seed, pair seed, Blender marker/version,
generator version, script SHA-256, taxonomy version, and timestamp. M6/M7
records explicitly state that artifacts are dummy contract fixtures.

Real Random Collision samples also record application version, generator ID,
complete scenario parameters, render parameters, violation parameters, and
annotation schema version. All generator randomness originates from the pair
seed through a fixed 32-bit deterministic generator.
