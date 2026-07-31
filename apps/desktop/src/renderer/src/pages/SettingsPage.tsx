import type { AppInfo, BlenderStatus, RuntimeTestStatus } from "../../../shared/desktop-api.js";
import { Icon } from "../components/Icon.js";

interface SettingsPageProps {
  readonly appInfo: AppInfo | null;
  readonly blenderStatus: BlenderStatus;
  readonly onBlenderStatusChange: (status: BlenderStatus) => void;
  readonly runtimeTestStatus: RuntimeTestStatus;
}

export function SettingsPage({ appInfo, blenderStatus, onBlenderStatusChange, runtimeTestStatus }: SettingsPageProps): React.JSX.Element {
  const installation = blenderStatus.installation;
  const detecting = blenderStatus.state === "DETECTING";
  const testing = runtimeTestStatus.state === "PREPARING" || runtimeTestStatus.state === "RUNNING";
  const usable = installation !== null && installation.compatibility !== "UNSUPPORTED";

  const detect = async (): Promise<void> => {
    onBlenderStatusChange({ state: "DETECTING", installation: null, message: "Searching for Blender…" });
    onBlenderStatusChange(await window.physynth.detectBlender());
  };

  return (
    <div className="functional-page settings-page">
      <div className="page-toolbar">
        <div>
          <span className="section-kicker">Application and runtime</span>
          <h2>Settings</h2>
          <p>Manage the persisted Blender executable and verify the local runtime.</p>
        </div>
      </div>

      <section className="settings-grid">
        <article className="settings-card wide">
          <div className="settings-heading"><div className={usable ? "settings-icon ready" : "settings-icon blocked"}><Icon name={usable ? "check" : "alert"} /></div><div><span>Blender runtime</span><h3>{installation === null ? "Not found" : `Blender ${installation.version.major}.${installation.version.minor}.${installation.version.patch}`}</h3></div></div>
          <p>{blenderStatus.message}</p>
          <dl>
            <div><dt>Compatibility</dt><dd>{installation?.compatibility.replaceAll("_", " ") ?? "Unavailable"}</dd></div>
            <div><dt>Discovery source</dt><dd>{installation?.source.replaceAll("_", " ") ?? "—"}</dd></div>
            <div><dt>Executable</dt><dd title={installation?.executablePath}>{installation?.executablePath ?? "No executable selected"}</dd></div>
          </dl>
          <div className="settings-actions">
            <button className="secondary-button" disabled={detecting} onClick={() => void detect()} type="button">Retry detection</button>
            <button className="primary-button" disabled={detecting} onClick={async () => onBlenderStatusChange(await window.physynth.locateBlender())} type="button">Choose blender.exe</button>
          </div>
        </article>

        <article className="settings-card">
          <div className="settings-heading"><div className="settings-icon"><Icon name="flask" /></div><div><span>Runtime verification</span><h3>{runtimeTestStatus.state.replaceAll("_", " ")}</h3></div></div>
          <p>{runtimeTestStatus.progressMessage}</p>
          {runtimeTestStatus.error !== null && <pre className="runtime-error">{runtimeTestStatus.error}</pre>}
          <div className="settings-actions">
            {testing ? <button className="secondary-button danger" onClick={() => void window.physynth.cancelRuntimeTest()} type="button">Cancel test</button> : <button className="primary-button" disabled={!usable} onClick={() => void window.physynth.runRuntimeTest()} type="button">Verify runtime</button>}
            {runtimeTestStatus.jobId !== null && <button className="text-button" onClick={() => void window.physynth.openRuntimeLogs()} type="button">Open logs</button>}
          </div>
        </article>

        <article className="settings-card">
          <div className="settings-heading"><div className="settings-icon"><Icon name="settings" /></div><div><span>Application</span><h3>{appInfo?.name ?? "PhySynth"}</h3></div></div>
          <dl>
            <div><dt>Version</dt><dd>{appInfo?.version ?? "—"}</dd></div>
            <div><dt>Platform</dt><dd>{appInfo?.platform ?? "—"}</dd></div>
            <div><dt>Security</dt><dd>Sandboxed renderer</dd></div>
          </dl>
          <p>Settings are stored in Electron user data. Blender is not bundled with the application.</p>
        </article>
      </section>
    </div>
  );
}
