# PhySynth

PhySynth Studio is a planned open-source desktop application for producing paired,
annotated synthetic physics-video datasets with a locally installed Blender.

This repository contains **M0–M10**, including the M4 Monaco custom Blender
Python editor integrated with M5 experiment configuration. Researchers can
validate trusted scripts in Blender, configure and persist experiments, run a
controlled no-Blender dataset-contract worker, and inspect staged, validated,
atomically published dummy or real Random Collision pairs.

## Requirements

- Node.js 20 or newer
- npm 10 or newer
- Blender 4.5 LTS or newer (required for runtime/script validation)

## Run the desktop application

```bash
npm install
npm run dev
```

On Windows PowerShell systems that block the `npm.ps1` shim, use `npm.cmd`
instead:

```powershell
npm.cmd install
npm.cmd run dev
```

## Verification

```bash
npm install
npm run check
```

If Blender is installed, run the optional real integration test:

```bash
npm run test:blender
npm run test:script-validation
npm run test:real-collision
npm run test:real-collision-failure
```

Run the no-Blender dataset integrations:

```bash
npm run test:dataset
npm run test:dataset-failure
```

The Job Queue action is explicitly named **Run Dataset Contract Test** because
its MP4 and PNG files are non-playable contract fixtures.

Custom Blender scripts execute native Python with the current user's
permissions and are not sandboxed. Only validate scripts you trust.

See [docs/architecture.md](docs/architecture.md) and
[docs/custom-script-editor.md](docs/custom-script-editor.md) for the current
design.

## Frame convention

All public frame identifiers are one-based and inclusive. Frame `1` corresponds
to `frame_000001.png`; an interval from frame `47` to `56` contains ten frames.

## License

No license has been selected yet. A license must be chosen before public release.
