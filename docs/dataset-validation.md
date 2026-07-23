# Dataset Validation

Validation is layered:

- `AnnotationValidator`: schema shape, IDs, taxonomy, temporal ranges, media
  metadata, and reproducibility.
- `SampleValidator`: video, exact one-based frame filenames, and annotation.
- `PairValidator`: pair identity, seed, expected media equality, both variants,
  parameters, and script.
- `DatasetValidator`: metadata, taxonomy, normalized manifest paths, published
  targets, two variants per pair, unique sample IDs, split membership, pair
  directories, and published count.

Real media validation verifies nontrivial MP4 size, exact PNG count/names, and
matching generated metadata. It does not yet decode/probe the MP4 stream. Dummy
`video.mp4` and PNG files are intentionally not decoded because they are
contract fixtures, not media.

Annotation frame fields are nullable. Every non-null frame is an integer in
`[1, total_frames]`; violation start/end must be both null or an ordered pair.

Pair publication lifecycle:

```text
.staging/<run>/<pair>
  -> complete dummy artifacts
  -> layered validation
  -> rename to samples/<pair>
  -> atomic manifest rewrite
  -> atomic split rewrite
```

Validation failure prevents rename and index mutation.

Real pairs additionally validate scenario/seed/render invariants, initial state
equality, stable IDs, event references, temporal ordering, selected
annotations, per-frame count, and in-bounds projected boxes.
