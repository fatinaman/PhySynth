# GPU acceleration

GPU acceleration is an experiment-level setting and is enabled by default in
PhySynth 0.15. Existing schema 1.0 experiment files without the field migrate to
`useGpu: true` when loaded.

## Rendering

- **Eevee:** Blender uses the graphics device through Eevee's raster pipeline.
  PhySynth now applies the configured render sample count to
  `scene.eevee.taa_render_samples` instead of only recording it.
- **Cycles:** when GPU acceleration is enabled, Blender devices are discovered at
  runtime in this preference order: OptiX, CUDA, HIP, Metal, then oneAPI. All
  devices for the chosen non-CPU backend are enabled and Cycles uses `GPU`.
- **Cycles CPU fallback:** if no supported GPU device can be configured, the job
  continues on CPU and records `CPU_FALLBACK`. Turning GPU acceleration off uses
  Cycles CPU deliberately.

Eevee fundamentally requires graphics hardware. Turning **Use GPU acceleration**
off disables explicit Cycles compute acceleration and hardware video encoding;
it does not turn Eevee into a CPU renderer.

## Video encoding

The main process probes the bundled FFmpeg encoder list with `spawn` and
`shell: false`. With GPU acceleration enabled it prefers NVIDIA `h264_nvenc`
using the balanced `p4` preset. If NVENC is absent or fails, encoding retries
with `libx264`. Correct and incorrect pair variants are forced to use the same
encoder so the pair invariant remains intact.

## Reproducibility metadata

Each real annotation records requested and effective engine, samples,
`gpu_requested`, `gpu_enabled`, backend, device names, video encoder, and whether
video encoding was hardware accelerated. Pair staging also contains
`encoding.json`, including fallback reasons when applicable.

## Verification

```powershell
npm.cmd run test:gpu
```

This runs a real one-pair Cycles integration and requires a supported local GPU.
On the development GTX 1650, the acceptance test selected OptiX for Cycles and
NVENC for both videos. The standard two-pair Eevee acceptance run completed in
about 35 seconds after acceleration, compared with about 64 seconds in the
immediately preceding pre-acceleration run. Timings vary by GPU, driver, Blender
version, resolution, samples, and system load.

The pipeline intentionally retains one active Blender pair worker. A 4 GB GPU
can lose more time to VRAM pressure or fail outright when several Blender
processes render concurrently. GPU utilization is therefore maximized within
each render/encode phase without unsafe automatic oversubscription.
