# Windows distribution

PhySynth uses Electron Builder with an NSIS target. The installer is per-user,
supports a selectable installation directory, and creates Start Menu and
desktop shortcuts. Blender is discovered separately and is not bundled.

## Requirements

- Windows x64
- Node.js 22.12 or newer for building
- A local Blender 4.5 LTS or newer for Blender-backed workflows

## Build

```powershell
npm.cmd install
npm.cmd run check
npm.cmd run dist:win
```

Artifacts are written to `release/`:

- `PhySynth-Setup-<version>-x64.exe`: distributable NSIS installer
- `win-unpacked/PhySynth.exe`: unpacked application for smoke testing

The installer is currently unsigned. Windows SmartScreen may warn until a
trusted code-signing certificate is configured through Electron Builder's
standard signing environment variables.

Blender runtime scripts and taxonomy files are copied as application resources.
FFmpeg is unpacked from the application archive because it must be spawned as a
native executable.

## Local Windows policy compatibility

Some Windows policies block Electron Builder from executing its temporary unsigned
NSIS bootstrap while extracting the generated uninstaller. The distribution
command applies a guarded build-time patch that invokes Electron Builder's own
non-executing UninstallerReader instead. The script fails closed if the expected
Electron Builder implementation changes.
