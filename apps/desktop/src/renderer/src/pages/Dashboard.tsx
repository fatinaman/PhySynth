import type { DatasetRun } from "../../../../../../packages/contracts/src/jobs.js";
import { Icon } from "../components/Icon.js";
import type {
  BlenderStatus,
  RuntimeTestStatus,
} from "../../../shared/desktop-api.js";

interface DashboardProps {
  readonly blenderStatus: BlenderStatus;
  readonly datasetRun: DatasetRun | null;
  readonly onBlenderStatusChange: (status: BlenderStatus) => void;
  readonly runtimeTestStatus: RuntimeTestStatus;
  readonly onNavigate: (page: "generator" | "settings" | "browser") => void;
}

export function Dashboard({
  blenderStatus,
  datasetRun,
  onBlenderStatusChange,
  onNavigate,
  runtimeTestStatus,
}: DashboardProps): React.JSX.Element {
  const installation = blenderStatus.installation;
  const isDetecting = blenderStatus.state === "DETECTING";
  const canGenerate =
    installation !== null && installation.compatibility !== "UNSUPPORTED";
  const version =
    installation === null
      ? null
      : `${installation.version.major}.${installation.version.minor}.${installation.version.patch}`;
  const statusIcon =
    installation?.compatibility === "SUPPORTED"
      ? "check"
      : installation === null
        ? "alert"
        : "alert";

  const detect = async (): Promise<void> => {
    onBlenderStatusChange({
      state: "DETECTING",
      installation: null,
      message: "Searching for Blender…",
    });
    onBlenderStatusChange(await window.physynth.detectBlender());
  };

  const locate = async (): Promise<void> => {
    onBlenderStatusChange(await window.physynth.locateBlender());
  };
  const datasetActive =
    datasetRun !== null &&
    ["PREPARING_DATASET", "RUNNING", "CANCELLING"].includes(datasetRun.state);
  const outputName = datasetRun?.datasetDirectory?.split(/[\\/]/).at(-1) ?? "Not selected";
  const runtimeRunning =
    runtimeTestStatus.state === "PREPARING" ||
    runtimeTestStatus.state === "RUNNING";

  return (
    <div className="dashboard">
      <section className="hero-panel">
        <div className="hero-copy">
          <span className="section-kicker">Synthetic physics, controlled</span>
          <h2>Build datasets that preserve the experiment.</h2>
          <p>
            Generate paired, frame-aligned simulations with reproducible
            parameters and research-grade annotation contracts.
          </p>
          <div className="hero-actions">
            <button
              className="primary-button"
              disabled={!canGenerate}
              onClick={() => onNavigate("generator")}
              type="button"
            >
              <Icon name="plus" size={18} />
              New dataset
            </button>
            <button
              className="secondary-button"
              onClick={() => onNavigate("browser")}
              type="button"
            >
              Open dataset
            </button>
          </div>
        </div>
        <div className="orbit-visual" aria-hidden="true">
          <div className="orbit orbit-one"><span /></div>
          <div className="orbit orbit-two"><span /></div>
          <div className="core"><Icon name="flask" size={34} /></div>
        </div>
      </section>

      <section className="status-grid" aria-label="System overview">
        <article className="status-card blender-card">
          <div className={`card-icon ${canGenerate ? "" : "warning"}`}>
            <Icon name={isDetecting ? "clock" : statusIcon} />
          </div>
          <div className="card-body">
            <span className="card-label">Blender runtime</span>
            <strong>
              {isDetecting
                ? "Detecting Blender…"
                : version === null
                  ? "Blender Not Found"
                  : `Blender ${version} · ${installation?.compatibility.replaceAll("_", " ")}`}
            </strong>
            <p>{blenderStatus.message}</p>
            {installation !== null && (
              <span className="runtime-path" title={installation.executablePath}>
                {installation.executablePath}
              </span>
            )}
          </div>
          <div className="runtime-actions">
            <button
              className="text-button"
              disabled={isDetecting}
              onClick={() => void locate()}
              type="button"
            >
              Locate
            </button>
            <button
              className="text-button"
              disabled={isDetecting}
              onClick={() => void detect()}
              type="button"
            >
              Retry <Icon name="arrow" size={16} />
            </button>
          </div>
        </article>

        <article className="metric-card">
          <div className="card-icon"><Icon name="queue" /></div>
          <span className="card-label">Active runs</span>
          <strong className="metric">{datasetActive ? 1 : 0}</strong>
          <small>{datasetRun?.currentPairId ?? datasetRun?.state.replaceAll("_", " ") ?? "Queue idle"}</small>
        </article>

        <article className="metric-card">
          <div className="card-icon"><Icon name="check" /></div>
          <span className="card-label">Completed pairs</span>
          <strong className="metric">{datasetRun?.completedCount ?? 0}</strong>
          <small>{datasetRun === null ? "No run started" : `${datasetRun.overallProgress}% overall`}</small>
        </article>

        <article className="metric-card">
          <div className="card-icon"><Icon name="clock" /></div>
          <span className="card-label">Last output</span>
          <strong className="metric small" title={datasetRun?.datasetDirectory ?? ""}>{outputName}</strong>
          <small>{datasetRun?.finishedAt === null || datasetRun?.finishedAt === undefined ? "No completed run" : new Date(datasetRun.finishedAt).toLocaleString()}</small>
        </article>
      </section>

      <section className="content-grid">
        <article className="panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">Foundation status</span>
              <h3>Research invariants are already defined</h3>
            </div>
              <span className="status-pill">M2</span>
          </div>
          <div className="invariant-list">
            {[
              "One-based, frame-aligned pair correspondence",
              "Stable object identity across both variants",
              "Canonical annotations before publication",
              "Pair-safe deterministic dataset splitting",
            ].map((text) => (
              <div className="invariant" key={text}>
                <span><Icon name="shield" size={17} /></span>
                {text}
              </div>
            ))}
          </div>
        </article>

        <article className="panel next-panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">Runtime verification</span>
              <h3>{runtimeTestStatus.state.replaceAll("_", " ")}</h3>
            </div>
            <span className={`runtime-state ${runtimeTestStatus.state.toLowerCase()}`}>
              {runtimeTestStatus.lastEvent ?? "M3"}
            </span>
          </div>
          <p>{runtimeTestStatus.progressMessage}</p>
          {runtimeTestStatus.error !== null && (
            <pre className="runtime-error">{runtimeTestStatus.error}</pre>
          )}
          <div className="runtime-test-actions">
            {runtimeRunning ? (
              <button
                className="secondary-button"
                onClick={() => void window.physynth.cancelRuntimeTest()}
                type="button"
              >
                Cancel test
              </button>
            ) : (
              <button
                className="secondary-button"
                disabled={!canGenerate}
                onClick={() => void window.physynth.runRuntimeTest()}
                type="button"
              >
                Verify runtime
              </button>
            )}
            {runtimeTestStatus.jobId !== null && (
              <button
                className="text-button"
                onClick={() => void window.physynth.openRuntimeLogs()}
                type="button"
              >
                Open logs
              </button>
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
