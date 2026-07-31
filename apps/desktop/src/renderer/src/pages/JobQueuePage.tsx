import { useState } from "react";
import type { ExperimentConfig } from "../../../../../../packages/contracts/src/experiment.js";
import type { DatasetRun } from "../../../../../../packages/contracts/src/jobs.js";
import { isPhysicsTemplateId, physicsTemplateName } from "../../../../../../packages/contracts/src/templates.js";
import { Icon } from "../components/Icon.js";

interface JobQueuePageProps {
  readonly blenderAvailable: boolean;
  readonly experiment: ExperimentConfig | null;
  readonly run: DatasetRun | null;
}

export function JobQueuePage({
  blenderAvailable,
  experiment,
  run,
}: JobQueuePageProps): React.JSX.Element {
  const [failPair, setFailPair] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [workerType, setWorkerType] = useState<
    "DATASET_CONTRACT_TEST" | "BLENDER_COLLISION"
  >("BLENDER_COLLISION");
  const active =
    run !== null &&
    ["PREPARING_DATASET", "RUNNING", "CANCELLING"].includes(run.state);
  const physicsTemplate =
    experiment?.source.type === "BUILT_IN_TEMPLATE" &&
    isPhysicsTemplateId(experiment.source.templateId)
      ? experiment.source.templateId
      : null;
  const canStart =
    experiment !== null &&
    !active &&
    (workerType === "DATASET_CONTRACT_TEST" || (blenderAvailable && physicsTemplate !== null));

  const start = async (): Promise<void> => {
    if (experiment === null) return;
    try {
      await window.physynth.createDatasetContractTestRun({
        experiment,
        workerType,
        failPairIndex: failPair.trim() === "" ? null : Number(failPair),
      });
      setMessage(
        workerType === "BLENDER_COLLISION"
          ? physicsTemplate === null ? "Real Blender generation started." : "Real Blender " + physicsTemplateName(physicsTemplate) + " generation started."
          : "Dummy contract test started. No Blender rendering will occur.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not start run.");
    }
  };

  return (
    <div className="queue-page">
      <div className="page-toolbar">
        <div>
          <span className="section-kicker">M8–M10 · selectable worker</span>
          <h2>Dataset Job Queue</h2>
          <p>
            Choose the fast contract fixture or a real Blender physics-template
            generation.
          </p>
        </div>
        <div className="toolbar-actions">
          {run?.datasetDirectory !== null && run?.datasetDirectory !== undefined && (
            <button className="secondary-button" onClick={() => void window.physynth.openDatasetRunLogs()} type="button">
              Open logs
            </button>
          )}
          {active ? (
            <button className="secondary-button danger" onClick={() => void window.physynth.cancelDatasetRun()} type="button">
              Cancel run
            </button>
          ) : (
            <button className="primary-button" disabled={!canStart} onClick={() => void start()} type="button">
              <Icon name="flask" size={16} />{workerType === "BLENDER_COLLISION" ? "Run Real Blender Dataset" : "Run Dataset Contract Test"}
            </button>
          )}
        </div>
      </div>

      <section className="queue-controls">
        <label>
          Worker mode
          <select
            value={workerType}
            onChange={(event) =>
              setWorkerType(
                event.target.value as
                  | "DATASET_CONTRACT_TEST"
                  | "BLENDER_COLLISION",
              )
            }
          >
            <option value="BLENDER_COLLISION">Real Blender — selected physics template</option>
            <option value="DATASET_CONTRACT_TEST">Contract Test (dummy)</option>
          </select>
        </label>
        <label>
          Failure injection pair
          <input
            min="1"
            placeholder="Optional, e.g. 3"
            type="number"
            value={failPair}
            onChange={(event) => setFailPair(event.target.value)}
          />
        </label>
        <div className="dummy-warning">
          <Icon name="alert" size={18} />
          {workerType === "BLENDER_COLLISION"
            ? !blenderAvailable
              ? "Blender is unavailable. Detect or locate it in Settings."
              : physicsTemplate === null
                ? "Real mode requires a supported physics template; custom scripts remain validation-only."
                : "Real mode publishes playable paired media only after validation succeeds."
            : "Placeholder MP4 and PNG files are contract fixtures, not media."}
        </div>
      </section>
      {message !== null && <div className="form-message">{message}</div>}

      {run === null ? (
        <section className="empty-queue">
          <div className="placeholder-icon"><Icon name="queue" size={32} /></div>
          <h3>No dataset contract run</h3>
          <p>Configure an experiment, then start a controlled M7 test run.</p>
        </section>
      ) : (
        <>
          <section className="run-overview">
            <div><span>Dataset</span><strong>{run.experiment.dataset.name}</strong></div>
            <div><span>Run state</span><strong className={`run-state ${run.state.toLowerCase()}`}>{run.state.replaceAll("_", " ")}</strong></div>
            <div><span>Progress</span><strong>{run.completedCount + run.failedCount + run.cancelledCount} / {run.jobs.length}</strong></div>
            <div><span>Completed</span><strong>{run.completedCount}</strong></div>
            <div><span>Failed</span><strong>{run.failedCount}</strong></div>
            <div><span>Cancelled</span><strong>{run.cancelledCount}</strong></div>
          </section>
          <div className="queue-progress"><span style={{ width: `${run.overallProgress}%` }} /></div>
          {run.error !== null && <pre className="runtime-error queue-error">{run.error}</pre>}
          <section className="job-table">
            <div className="job-row heading"><span>Pair</span><span>State</span><span>Progress</span><span>Error</span></div>
            {run.jobs.slice(0, 500).map((job) => (
              <div className="job-row" key={job.jobId}>
                <strong>{job.pairId}</strong>
                <span className={`job-state ${job.state.toLowerCase()}`}>{job.state.replaceAll("_", " ")}</span>
                <span>{job.progress}%</span>
                <span title={job.error ?? ""}>{job.error ?? "—"}</span>
              </div>
            ))}
            {run.jobs.length > 500 && <div className="job-limit">Showing the first 500 of {run.jobs.length} jobs.</div>}
          </section>
        </>
      )}
    </div>
  );
}
