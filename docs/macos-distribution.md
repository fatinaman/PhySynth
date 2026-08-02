# macOS distribution

PhySynth produces separate native DMGs for Intel x64 and Apple Silicon arm64.
Building on matching GitHub-hosted macOS runners ensures Electron and the
bundled FFmpeg executable use the correct architecture.

## GitHub Actions

Open Actions, select **Build macOS DMG**, and choose **Run workflow**. The same
workflow runs for version tags matching v*. It performs a locked dependency
install, the complete project check, a native DMG build, and artifact upload.

Artifacts are named:

- PhySynth-macOS-x64
- PhySynth-macOS-arm64

## Local macOS build

On Apple Silicon:

    npm ci
    npm run check
    npm run dist:mac -- --arm64

On Intel, replace arm64 with x64.

## Signing status

The checked-in workflow intentionally creates unsigned development DMGs.
Unsigned applications can be blocked or warned about by Gatekeeper. Public
distribution requires an Apple Developer ID Application certificate and Apple
notarization credentials. Do not claim the current artifacts are notarized.

## Scope

DMG creation requires macOS tooling and is not executed on Windows. The workflow
uses native macOS runners and uploads each architecture as a separate artifact.