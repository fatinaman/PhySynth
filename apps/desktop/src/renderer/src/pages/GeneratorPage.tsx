import { useMemo, useState } from "react";
import type { ExperimentConfig } from "../../../../../../packages/contracts/src/experiment.js";
import { validateExperimentConfig } from "../../../../../../packages/contracts/src/experiment-validation.js";
import type { DatasetRun } from "../../../../../../packages/contracts/src/jobs.js";
import { isPhysicsTemplateId, physicsTemplateName } from "../../../../../../packages/contracts/src/templates.js";
import { Icon } from "../components/Icon.js";
import type { PageId } from "../navigation.js";

interface GeneratorPageProps {
  readonly experiment: ExperimentConfig;
  readonly run: DatasetRun | null;
  readonly blenderAvailable: boolean;
  readonly onChange: (config: ExperimentConfig) => void;
  readonly onNavigate: (page: PageId) => void;
}

export function GeneratorPage({
  experiment,
  run,
  blenderAvailable,
  onChange,
  onNavigate,
}: GeneratorPageProps): React.JSX.Element {
  const [message, setMessage] = useState<string | null>(null);
  const issues = useMemo(() => validateExperimentConfig(experiment), [experiment]);
  const active = run !== null && ["PREPARING_DATASET", "RUNNING", "CANCELLING"].includes(run.state);
  const physicsTemplate =
    experiment.source.type === "BUILT_IN_TEMPLATE" &&
    isPhysicsTemplateId(experiment.source.templateId)
      ? experiment.source.templateId
      : null;
  const realReady = blenderAvailable && physicsTemplate !== null && issues.length === 0 && !active;
  const contractReady = issues.length === 0 && !active;

  const start = async (workerType: "BLENDER_COLLISION" | "DATASET_CONTRACT_TEST"): Promise<void> => {
    setMessage(null);
    try {
      await window.physynth.createDatasetContractTestRun({
        experiment,
        workerType,
        failPairIndex: null,
      });
      setMessage(workerType === "BLENDER_COLLISION" ? "Real Blender generation started." : "Dataset contract test started.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not start generation.");
    }
  };

  return (
    <div className="functional-page generator-page">
      <div className="page-toolbar">
        <div>
          <span className="section-kicker">End-to-end generation</span>
          <h2>Generator</h2>
          <p>Review the active experiment and start a validated dataset run.</p>
        </div>
        <div className="toolbar-actions">
          <button className="secondary-button" onClick={() => onNavigate("configuration")} type="button">Configure details</button>
          <button className="primary-button" disabled={!realReady} onClick={() => void start("BLENDER_COLLISION")} type="button">
            <Icon name="spark" size={16} /> Run Real Dataset
          </button>
        </div>
      </div>

      {message !== null && <div className="form-message">{message}</div>}
      <section className="readiness-grid">
        <div className={blenderAvailable ? "ready" : "blocked"}><span>Blender</span><strong>{blenderAvailable ? "Ready" : "Unavailable"}</strong><small>Required for real rendering</small></div>
        <div className={physicsTemplate !== null ? "ready" : "blocked"}><span>Generator</span><strong>{physicsTemplate === null ? "Custom script" : physicsTemplateName(physicsTemplate)}</strong><small>{physicsTemplate === null ? "Validation only" : "Annotation-aware"}</small></div>
        <div className={issues.length === 0 ? "ready" : "blocked"}><span>Configuration</span><strong>{issues.length === 0 ? "Valid" : `${issues.length} issue${issues.length === 1 ? "" : "s"}`}</strong><small>Checked again in the main process</small></div>
        <div><span>Output</span><strong title={experiment.output.rootDirectory}>{experiment.output.rootDirectory || "Not selected"}</strong><small>Dataset root directory</small></div>
      </section>

      <section className="generator-controls form-section">
        <div className="form-section-title"><span>01</span><div><h3>Quick setup</h3><p>Common controls for a small or large run.</p></div></div>
        <div className="form-grid four">
          <label>Dataset name<input value={experiment.dataset.name} onChange={(event) => onChange({ ...experiment, dataset: { ...experiment.dataset, name: event.target.value } })} /></label>
          <label>Number of pairs<input min="1" type="number" value={experiment.dataset.pairCount} onChange={(event) => onChange({ ...experiment, dataset: { ...experiment.dataset, pairCount: Number(event.target.value) } })} /></label>
          <label>Total frames<input min="1" type="number" value={experiment.video.totalFrames} onChange={(event) => onChange({ ...experiment, video: { ...experiment.video, totalFrames: Number(event.target.value) } })} /></label>
          <label>Dataset seed<input type="number" value={experiment.dataset.seed} onChange={(event) => onChange({ ...experiment, dataset: { ...experiment.dataset, seed: Number(event.target.value) } })} /></label>
        </div>
        <div className="generator-summary-line">
          <span>{experiment.video.resolution.width} × {experiment.video.resolution.height}</span>
          <span>{experiment.video.fps} FPS</span>
          <span>{experiment.render.engine.replace("BLENDER_", "")}</span>
          <span>{experiment.render.samples} samples</span>
          <label className="gpu-quick-toggle"><input checked={experiment.render.useGpu} onChange={(event) => onChange({ ...experiment, render: { ...experiment.render, useGpu: event.target.checked } })} type="checkbox" /> GPU {experiment.render.useGpu ? "ON" : "OFF"}</label>
          <span>{experiment.annotations.selected.length} annotations</span>
        </div>
        <div className="output-picker"><div><span>Dataset output root</span><strong title={experiment.output.rootDirectory}>{experiment.output.rootDirectory}</strong></div><button type="button" onClick={async () => { const directory = await window.physynth.chooseExperimentOutputDirectory(); if (directory !== null) onChange({ ...experiment, output: { rootDirectory: directory } }); }}>Choose folder</button></div>
      </section>

      {issues.length > 0 && (
        <section className="configuration-issues">
          <strong>Resolve these before generation</strong>
          {issues.slice(0, 8).map((issue) => <div key={`${issue.path}-${issue.code}`}><span>{issue.path}</span><p>{issue.message}</p></div>)}
        </section>
      )}

      <section className="generation-actions">
        <div><strong>Real Blender dataset</strong><span>Playable MP4, PNG frames, canonical annotations, manifests, and validation.</span></div>
        <button className="primary-button" disabled={!realReady} onClick={() => void start("BLENDER_COLLISION")} type="button">Run Real Dataset</button>
        <div><strong>Contract-only test</strong><span>Fast structural test with intentionally non-playable fixture media.</span></div>
        <button className="secondary-button" disabled={!contractReady} onClick={() => void start("DATASET_CONTRACT_TEST")} type="button">Run Contract Test</button>
      </section>

      {run !== null && (
        <section className="compact-run-card">
          <div><span>Current run</span><strong>{run.state.replaceAll("_", " ")}</strong></div>
          <div><span>Progress</span><strong>{run.overallProgress}%</strong></div>
          <div><span>Pairs</span><strong>{run.completedCount} / {run.jobs.length}</strong></div>
          <button className="secondary-button" onClick={() => onNavigate("jobs")} type="button">Open Job Queue</button>
        </section>
      )}
    </div>
  );
}
