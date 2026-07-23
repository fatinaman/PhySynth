# Blender Discovery

## Search order

Each automatic detection run checks candidates in this exact source order:

1. Previously verified and saved executable path.
2. Absolute `blender`/`blender.exe` candidates derived from each PATH entry.
3. Standard platform locations.

Windows standard discovery enumerates version directories below:

```text
%ProgramFiles%\Blender Foundation\
%ProgramFiles(x86)%\Blender Foundation\
```

Linux candidates begin with:

```text
/usr/bin/blender
/usr/local/bin/blender
```

Snap and `/opt` candidates follow those primary locations. Duplicate paths are
removed while preserving the first source and order.

## Verification

Every candidate must exist and pass:

```text
<candidate> --version
```

Electron uses `child_process.spawn` with `shell: false`, a ten-second timeout,
and a 64 KiB output cap. A zero exit code and a parseable `Blender X.Y[.Z]`
version are both required.

## Compatibility policy

- Blender 4.5.x: `SUPPORTED`.
- Older than Blender 4.5: `UNSUPPORTED`.
- Newer than Blender 4.5, including 5.x: `UNTESTED_BUT_ALLOWED`.

Unsupported installations remain visible for diagnosis but keep generation
disabled. Untested newer versions display a warning and may enable future
generation.

## Manual selection and persistence

The renderer can request the native picker but cannot supply a path. The main
process verifies the selected file before saving it beneath Electron's
platform-specific `userData` directory as `physynth-settings.json`. Settings are
written to a temporary sibling file and renamed into place.

Invalid, missing, or unreadable settings safely fall back to automatic
detection. Cancellation preserves the current status.
