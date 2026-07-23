# Dataset Contract

## Canonical layout

```text
dataset_name/
  dataset.json
  manifest.jsonl
  taxonomy.json
  experiments/
    experiment_001.json
  splits/
    train.txt
    validation.txt
    test.txt
  samples/
    pair_000001/
      pair.json
      parameters.json
      script.py
      correct/
        video.mp4
        annotation.json
        frames/frame_000001.png
      incorrect/
        video.mp4
        annotation.json
        frames/frame_000001.png
  exports/
  logs/
  .staging/
```

Manifest paths are relative to the dataset root and use `/` separators on all
platforms. There is one JSON Lines record per video variant. A pair therefore
has two records connected by `pair_id`.

## Identifier convention

- Dataset: stable UUID or user-provided slug plus UUID.
- Experiment: `experiment_000001`.
- Pair: `pair_000001`.
- Samples: `pair_000001_correct` and `pair_000001_incorrect`.
- Objects: `object_001`, stable across frames and both variants.
- Events: `event_001`, scoped to one annotation.

## Frames and temporal intervals

Frame IDs are one-based. Start and end frames are inclusive. For total frame
count `N`, every referenced frame is in `[1, N]` and maps to
`frames/frame_NNNNNN.png`. No temporal violation inserts or removes frames.

## Manifest record

Each line contains `sample_id`, `pair_id`, `variant`, relative `video` and
`annotation` paths, and pair-level `split`. Both variants must share a split.

## Publication rule

Only validated pairs may appear under `samples/` or in `manifest.jsonl`.
Incomplete work stays in `.staging/<run-id>/`. Canonical annotation JSON is
always generated even when additional exporters are selected.

Contract-test mode uses explicitly marked non-playable dummy artifacts. Real
mode writes PNG frames and playable H.264 MP4. A pair is renamed from staging
to `samples/` only after pair, sample,
annotation, taxonomy, frame, identity, and reproducibility validation succeeds.
The manifest and split index are rewritten through sibling temporary files.
Index failure triggers a best-effort rollback of both indexes and the pair move.
