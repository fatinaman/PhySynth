# Dataset Job Queue

M7 turns one validated `ExperimentConfig` into one `DatasetRun` and N ordered
`PairGenerationJob` records.

Pair states:

```text
QUEUED -> PREPARING -> GENERATING_CORRECT -> GENERATING_INCORRECT
-> EXTRACTING_FRAMES -> ANNOTATING -> VALIDATING -> PUBLISHING -> COMPLETED
```

Active states may transition to `FAILED` or `CANCELLED`. Illegal transitions
throw and are unit tested.

Run states:

```text
IDLE -> PREPARING_DATASET -> RUNNING
-> COMPLETED | COMPLETED_WITH_FAILURES | FAILED
```

Cancellation uses `CANCELLING -> CANCELLED`. Completed pairs stay published,
queued jobs become cancelled, and the active dummy worker stops at a filesystem
boundary. Partial staged work never publishes.

Failure injection intentionally omits one annotation. That pair fails layered
validation, stays staged, and is absent from samples, manifest, and split files.
Later jobs continue.

M7 persists run snapshots and a JSONL run log under `logs/`. On restart these
files are diagnostic only: automatic recovery is not implemented and the UI
starts without restoring the old run.

Configured concurrency is stored for future work; actual M7 concurrency is one.
The renderer displays at most 500 job rows while full state remains persisted.

M8 adds `DATASET_CONTRACT_TEST` and `BLENDER_COLLISION` worker modes. Real
cancellation terminates the active Blender or bundled-FFmpeg child, blocks
publication, retains staging logs, and preserves earlier published pairs.
