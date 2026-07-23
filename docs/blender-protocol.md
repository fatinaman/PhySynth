# Blender Process Protocol

## Invocation

The main process will invoke Blender without a shell:

```text
blender --background --python-exit-code 1 --python blender/runtime/bootstrap.py -- --job <absolute-job-json>
```

The exact executable and bootstrap paths are passed as individual `spawn`
arguments. Large configuration values live in `job.json`, never on the command
line.

## Job envelope

The JSON job includes a protocol version, job/pair IDs, operation, script path,
staging directory, seeds, experiment configuration, and requested annotation
profile. Paths are absolute only inside this transient envelope; published
dataset metadata uses relative POSIX-style paths.

## Standard output

Blender may print arbitrary output. Only a complete line beginning with the
ASCII prefix below is parsed as a structured event:

```text
PHYSYNTH_EVENT {"protocol_version":"1.0","type":"FRAME_PROGRESS","job_id":"job_01","frame":34,"total":120}
```

The parser ignores malformed structured lines as events but retains them in the
raw log. Events are discriminated unions; unknown event types are logged and
ignored for forward compatibility.

Defined initial event types are `RUNTIME_READY`, `SIMULATION_STARTED`,
`VARIANT_STARTED`, `FRAME_PROGRESS`, `VARIANT_COMPLETE`,
`ANNOTATION_COMPLETE`, `VALIDATION_COMPLETE`, `WARNING`, and `ERROR`.

Real pair generation additionally uses `SCENARIO_READY` and
`PAIR_VALIDATION_READY`. All events must match the expected protocol version
and job ID before they can affect queue state.

The bootstrap supports two controlled operations:

- `VERIFY_RUNTIME` runs the fixed M3 smoke test.
- `VALIDATE_SCRIPT` runs the M4 script copied into the validation job.

Both emit `RUNTIME_READY`; success emits `VALIDATION_COMPLETE`; uncaught Python
or bootstrap errors emit `ERROR` and exit nonzero. Other event types remain
reserved.

## Completion and failure

- Exit `0`: process completed; output still requires host-side validation.
- Exit `1`: Python or bootstrap failure (`--python-exit-code 1`).
- Other nonzero exit/signal: Blender/process failure or cancellation.

An exit code never makes a job or pair successful by itself. M3 runtime
verification and M4 script validation additionally require
`VALIDATION_COMPLETE`. The DatasetManager checks all required files and
invariants before atomic publication.

## Cancellation

M3 requests process termination and follows with forced termination after five
seconds if the child remains active. The cancellation flag wins over a racing
successful exit. Dataset publication markers will be added once publishing
exists.
