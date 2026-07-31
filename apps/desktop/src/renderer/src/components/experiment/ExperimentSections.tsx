import { ANNOTATION_IDS, FUTURE_ANNOTATION_IDS, type ExperimentConfig, type ValidationIssue } from "../../../../../../../packages/contracts/src/experiment.js";
import { MAJOR_CATEGORIES } from "../../../../../../../packages/contracts/src/domain.js";

interface SectionProps {
  readonly config: ExperimentConfig;
  readonly update: (config: ExperimentConfig) => void;
  readonly issues: readonly ValidationIssue[];
}

const errorFor = (
  issues: readonly ValidationIssue[],
  path: string,
): string | null =>
  issues.find((entry) => entry.path === path || entry.path.startsWith(`${path}.`))
    ?.message ?? null;

function FieldError({
  issues,
  path,
}: {
  readonly issues: readonly ValidationIssue[];
  readonly path: string;
}): React.JSX.Element | null {
  const message = errorFor(issues, path);
  return message === null ? null : <span className="field-error">{message}</span>;
}

const numeric = (value: string): number => Number(value);

export function ExperimentIdentitySection({
  config,
  update,
  issues,
}: SectionProps): React.JSX.Element {
  return (
    <section className="form-section">
      <div className="form-section-title"><span>01</span><div><h3>Experiment</h3><p>Stable identity and reproducible source.</p></div></div>
      <div className="form-grid two">
        <label>Experiment name<input value={config.experimentName} onChange={(event) => update({ ...config, experimentName: event.target.value })} /><FieldError issues={issues} path="experimentName" /></label>
        <label>Experiment ID<input value={config.experimentId} onChange={(event) => update({ ...config, experimentId: event.target.value })} /><FieldError issues={issues} path="experimentId" /></label>
      </div>
      <div className="source-summary">
        <strong>{config.source.type === "CUSTOM_SCRIPT" ? "Custom script" : "Built-in template"}</strong>
        <span>{config.source.type === "CUSTOM_SCRIPT" ? config.source.scriptName : `${config.source.templateId} · ${config.source.templateVersion}`}</span>
        <button
          className="secondary-button"
          type="button"
          onClick={() =>
            update({
              ...config,
              source: {
                type: "BUILT_IN_TEMPLATE",
                templateId: "RANDOM_COLLISION",
                templateVersion: "1.0.0",
                parameters: {},
              },
              violation: {
                ...config.violation,
                majorCategory: "TEMPORAL_CAUSAL",
                subtype: "EFFECT_BEFORE_CAUSE",
                timing: {
                  mode: "TEMPORAL_RATIO",
                  minPercent: 10,
                  maxPercent: 15,
                },
              },
            })
          }
        >
          Use Random Collision
        </button>
      </div>
    </section>
  );
}

export function DatasetSection({ config, update, issues }: SectionProps): React.JSX.Element {
  const balance = config.dataset.balance;
  return (
    <section className="form-section">
      <div className="form-section-title"><span>02</span><div><h3>Dataset</h3><p>Scale, deterministic seed, and class balance.</p></div></div>
      <div className="form-grid four">
        <label>Dataset name<input value={config.dataset.name} onChange={(event) => update({ ...config, dataset: { ...config.dataset, name: event.target.value } })} /></label>
        <label>Number of pairs<input min="1" type="number" value={config.dataset.pairCount} onChange={(event) => update({ ...config, dataset: { ...config.dataset, pairCount: numeric(event.target.value) } })} /></label>
        <label>Dataset seed<div className="inline-input"><input type="number" value={config.dataset.seed} onChange={(event) => update({ ...config, dataset: { ...config.dataset, seed: numeric(event.target.value) } })} /><button type="button" onClick={() => { const seed = new Uint32Array(1); crypto.getRandomValues(seed); update({ ...config, dataset: { ...config.dataset, seed: seed[0] ?? 42 } }); }}>Randomize</button></div></label>
        <label>Valid / invalid<div className="split-input"><input type="number" value={balance.validPercent} onChange={(event) => update({ ...config, dataset: { ...config.dataset, balance: { ...balance, validPercent: numeric(event.target.value) } } })} /><span>/</span><input type="number" value={balance.invalidPercent} onChange={(event) => update({ ...config, dataset: { ...config.dataset, balance: { ...balance, invalidPercent: numeric(event.target.value) } } })} /></div><FieldError issues={issues} path="dataset.balance" /></label>
      </div>
    </section>
  );
}

export function VideoSection({ config, update, issues }: SectionProps): React.JSX.Element {
  const setResolution = (preset: ExperimentConfig["video"]["resolution"]["preset"]): void => {
    const dimensions = preset === "480P" ? [854, 480] : preset === "720P" ? [1280, 720] : preset === "1080P" ? [1920, 1080] : [config.video.resolution.width, config.video.resolution.height];
    update({ ...config, video: { ...config.video, resolution: { preset, width: dimensions[0], height: dimensions[1] } as ExperimentConfig["video"]["resolution"] } });
  };
  return (
    <section className="form-section">
      <div className="form-section-title"><span>03</span><div><h3>Video</h3><p>One-based, inclusive frame output settings.</p></div></div>
      <div className="form-grid four">
        <label>Total frames<input min="1" type="number" value={config.video.totalFrames} onChange={(event) => update({ ...config, video: { ...config.video, totalFrames: numeric(event.target.value) } })} /></label>
        <label>FPS preset<select value={String(config.video.fpsPreset)} onChange={(event) => { const raw = event.target.value; const preset = raw === "CUSTOM" ? "CUSTOM" : Number(raw) as 24 | 25 | 30; update({ ...config, video: { ...config.video, fpsPreset: preset, fps: preset === "CUSTOM" ? config.video.fps : preset } }); }}><option value="24">24</option><option value="25">25</option><option value="30">30</option><option value="CUSTOM">Custom</option></select></label>
        <label>FPS<input min="1" max="240" type="number" value={config.video.fps} onChange={(event) => update({ ...config, video: { ...config.video, fps: numeric(event.target.value), fpsPreset: "CUSTOM" } })} /><FieldError issues={issues} path="video.fps" /></label>
        <label>Resolution<select value={config.video.resolution.preset} onChange={(event) => setResolution(event.target.value as ExperimentConfig["video"]["resolution"]["preset"])}><option value="480P">480p · 854×480</option><option value="720P">720p · 1280×720</option><option value="1080P">1080p · 1920×1080</option><option value="CUSTOM">Custom</option></select></label>
      </div>
      {config.video.resolution.preset === "CUSTOM" && <div className="form-grid two compact"><label>Width<input type="number" value={config.video.resolution.width} onChange={(event) => update({ ...config, video: { ...config.video, resolution: { preset: "CUSTOM", width: numeric(event.target.value), height: config.video.resolution.height } } })} /></label><label>Height<input type="number" value={config.video.resolution.height} onChange={(event) => update({ ...config, video: { ...config.video, resolution: { preset: "CUSTOM", width: config.video.resolution.width, height: numeric(event.target.value) } } })} /></label></div>}
      <FieldError issues={issues} path="video.resolution" />
    </section>
  );
}

export function ViolationSection({ config, update, issues }: SectionProps): React.JSX.Element {
  const timing = config.violation.timing;
  const setMode = (mode: ExperimentConfig["violation"]["timing"]["mode"]): void => {
    const next = mode === "EXPLICIT_FRAMES" ? { mode, startFrame: 52, endFrame: Math.min(73, config.video.totalFrames) } as const : mode === "RANDOM_RANGE" ? { mode, startMin: 30, startMax: 60, durationMin: 10, durationMax: 25 } as const : { mode, minPercent: 10, maxPercent: 30 } as const;
    update({ ...config, violation: { ...config.violation, timing: next } });
  };
  return (
    <section className="form-section">
      <div className="form-section-title"><span>04</span><div><h3>Violation</h3><p>Physics label and temporal window.</p></div></div>
      <div className="form-grid three">
        <label>Major category<select value={config.violation.majorCategory} onChange={(event) => update({ ...config, violation: { ...config.violation, majorCategory: event.target.value as ExperimentConfig["violation"]["majorCategory"] } })}>{MAJOR_CATEGORIES.map((category) => <option key={category} value={category}>{category.replaceAll("_", " ")}</option>)}</select></label>
        <label>Subtype<input value={config.violation.subtype} onChange={(event) => update({ ...config, violation: { ...config.violation, subtype: event.target.value } })} /></label>
        <label>Timing mode<select value={timing.mode} onChange={(event) => setMode(event.target.value as typeof timing.mode)}><option value="EXPLICIT_FRAMES">Explicit frames</option><option value="RANDOM_RANGE">Random range</option><option value="TEMPORAL_RATIO">Temporal ratio</option></select></label>
      </div>
      <div className="form-grid four compact">
        {timing.mode === "EXPLICIT_FRAMES" && <><label>Start frame<input type="number" value={timing.startFrame} onChange={(event) => update({ ...config, violation: { ...config.violation, timing: { ...timing, startFrame: numeric(event.target.value) } } })} /></label><label>End frame<input type="number" value={timing.endFrame} onChange={(event) => update({ ...config, violation: { ...config.violation, timing: { ...timing, endFrame: numeric(event.target.value) } } })} /></label></>}
        {timing.mode === "RANDOM_RANGE" && <>{(["startMin", "startMax", "durationMin", "durationMax"] as const).map((key) => <label key={key}>{key.replace(/([A-Z])/g, " $1")}<input type="number" value={timing[key]} onChange={(event) => update({ ...config, violation: { ...config.violation, timing: { ...timing, [key]: numeric(event.target.value) } } })} /></label>)}</>}
        {timing.mode === "TEMPORAL_RATIO" && <><label>Minimum %<input type="number" value={timing.minPercent} onChange={(event) => update({ ...config, violation: { ...config.violation, timing: { ...timing, minPercent: numeric(event.target.value) } } })} /></label><label>Maximum %<input type="number" value={timing.maxPercent} onChange={(event) => update({ ...config, violation: { ...config.violation, timing: { ...timing, maxPercent: numeric(event.target.value) } } })} /></label></>}
      </div>
      <FieldError issues={issues} path="violation.timing" />
    </section>
  );
}

export function AnnotationsSection({ config, update, issues }: SectionProps): React.JSX.Element {
  const selected = new Set(config.annotations.selected);
  return (
    <section className="form-section">
      <div className="form-section-title"><span>05</span><div><h3>Annotations</h3><p>Canonical metadata selected for generation.</p></div></div>
      <div className="annotation-grid">{ANNOTATION_IDS.map((id) => <label className="check-row" key={id}><input checked={selected.has(id)} disabled={id === "VALIDITY"} type="checkbox" onChange={(event) => update({ ...config, annotations: { selected: event.target.checked ? [...config.annotations.selected, id] : config.annotations.selected.filter((entry) => entry !== id) } })} /><span>{id.replaceAll("_", " ")}</span></label>)}</div>
      <div className="future-row">{FUTURE_ANNOTATION_IDS.map((id) => <span key={id}>{id.replaceAll("_", " ")} · unavailable</span>)}</div>
      <FieldError issues={issues} path="annotations.selected" />
    </section>
  );
}

export function RenderSection({ config, update, issues }: SectionProps): React.JSX.Element {
  return (
    <section className="form-section">
      <div className="form-section-title"><span>06</span><div><h3>Rendering and acceleration</h3><p>Quality controls with automatic hardware acceleration and safe fallback.</p></div></div>
      <div className="form-grid three">
        <label>Render engine<select value={config.render.engine} onChange={(event) => update({ ...config, render: { ...config.render, engine: event.target.value as ExperimentConfig["render"]["engine"] } })}><option value="BLENDER_EEVEE_NEXT">Eevee · fast GPU raster</option><option value="CYCLES">Cycles · path traced</option></select></label>
        <label>Render samples<input min="1" type="number" value={config.render.samples} onChange={(event) => update({ ...config, render: { ...config.render, samples: numeric(event.target.value) } })} /><FieldError issues={issues} path="render.samples" /></label>
        <label className="gpu-setting"><span>Use GPU acceleration</span><span className="toggle-row"><input checked={config.render.useGpu} onChange={(event) => update({ ...config, render: { ...config.render, useGpu: event.target.checked } })} type="checkbox" /><strong>{config.render.useGpu ? "On · recommended" : "Off"}</strong></span><small>Cycles selects OptiX/CUDA automatically. Video uses NVENC when available. Eevee always requires graphics hardware.</small></label>
      </div>
    </section>
  );
}
export function SplitsExecutionOutputSection({ config, update, issues }: SectionProps): React.JSX.Element {
  return (
    <section className="form-section">
      <div className="form-section-title"><span>07</span><div><h3>Splits, execution and output</h3><p>Pair-safe split percentages and local destination.</p></div></div>
      <div className="form-grid four">
        {(["train", "validation", "test"] as const).map((key) => <label key={key}>{key}<input type="number" value={config.splits[key]} onChange={(event) => update({ ...config, splits: { ...config.splits, [key]: numeric(event.target.value) } })} /></label>)}
        <label>Concurrency<input min="1" type="number" value={config.execution.concurrency} onChange={(event) => update({ ...config, execution: { concurrency: numeric(event.target.value) } })} /><small>M7 executes one worker; higher values are reserved.</small></label>
      </div>
      <FieldError issues={issues} path="splits" />
      <div className="output-picker"><div><span>Dataset output root</span><strong title={config.output.rootDirectory}>{config.output.rootDirectory}</strong><FieldError issues={issues} path="output.rootDirectory" /></div><button type="button" onClick={async () => { const directory = await window.physynth.chooseExperimentOutputDirectory(); if (directory !== null) update({ ...config, output: { rootDirectory: directory } }); }}>Choose folder</button></div>
    </section>
  );
}
