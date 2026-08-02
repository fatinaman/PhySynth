# PhySynth

PhySynth Studio is an open-source desktop application for producing paired,
annotated synthetic physics-video datasets with a locally installed Blender.

This repository contains **M0–M17**: secure Blender discovery and execution,
the Monaco custom-script workflow, experiment configuration, nine deterministic real rigid-body and causal templates, canonical publication, and synchronized dataset,
frame, annotation, and temporal inspection. Every visible workspace is connected to a supported capability; every advertised
physics template implements the complete dataset contract.

## Requirements

- Node.js 22.12 or newer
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
npm run test:gpu
npm run test:real-collision -- --template=DOMINO_CHAIN_REACTION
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

See [docs/application-guide.md](docs/application-guide.md), [docs/gpu-acceleration.md](docs/gpu-acceleration.md), [docs/architecture.md](docs/architecture.md), and
[docs/custom-script-editor.md](docs/custom-script-editor.md) for the current
design.


## macOS DMG

Native Intel and Apple Silicon DMGs are built on GitHub Actions so Electron and
the bundled FFmpeg executable match the target CPU. Run the **Build macOS DMG**
workflow manually or push a version tag. Local macOS commands are:

    npm ci
    npm run check
    npm run dist:mac -- --arm64

Use --x64 on an Intel Mac. CI artifacts are unsigned development builds until
Apple Developer ID signing and notarization credentials are configured.
## Frame convention

All public frame identifiers are one-based and inclusive. Frame `1` corresponds
to `frame_000001.png`; an interval from frame `47` to `56` contains ten frames.

## License

No license has been selected yet. A license must be chosen before public release.
