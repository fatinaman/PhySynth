# Custom Blender Script Editor

The Custom Script page bundles Monaco locally with Python syntax highlighting.
It provides a safe built-in example, reset, native `.py` load/save, live
SHA-256, Blender validation/cancellation, recent output, full-log opening, and
association with an experiment's `CUSTOM_SCRIPT` source.

## Trust model

Custom Blender scripts are arbitrary native Python. They execute inside Blender
with the current user's permissions and are not sandboxed. The page keeps this
warning visible. Electron and Node never execute or parse Python.

The renderer remains sandboxed and receives no filesystem, path, shell, or
process primitive. Native dialogs and process execution live in the main
process. Source is limited to 1 MiB of UTF-8 data in the main process; renderer
display is informational only.

## Validation flow

```text
React / Monaco
  -> named preload method
  -> allow-listed IPC handler
  -> ScriptValidationService
  -> <userData>/temp/jobs/validation_<uuid>
  -> child_process.spawn(shell: false)
  -> Blender bootstrap VALIDATE_SCRIPT
  -> Blender Python
```

Validation uses `IDLE`, `PREPARING`, `RUNNING`, `SUCCEEDED`, `FAILED`, and
`CANCELLED`. Exit code zero is necessary but not sufficient: the bootstrap must
also emit the expected versioned `VALIDATION_COMPLETE` event for that job.
Malformed events are retained as protocol output and cannot establish success.

Complete stdout, stderr, and structured events stay in the job directory.
Renderer state receives only a bounded recent-output tail. **Open Complete
Logs** asks the main process to open the known active job directory; it does not
accept a renderer path.

## Experiment association

**Use in Experiment** writes the current script ID, name, source, and SHA-256 to
the existing M5 `CUSTOM_SCRIPT` discriminated union. Experiment save/load
continues to verify that the persisted source matches the stored hash. M4 does
not enqueue or render datasets.
