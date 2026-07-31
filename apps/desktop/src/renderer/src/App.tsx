import { useEffect, useState } from "react";
import type { ExperimentConfig } from "../../../../../packages/contracts/src/experiment.js";
import type { DatasetRun } from "../../../../../packages/contracts/src/jobs.js";
import type { ScriptValidationStatus } from "../../../../../packages/contracts/src/script.js";
import { associateCustomScript } from "../../../../../packages/contracts/src/script.js";
import type { AppInfo, BlenderStatus, RuntimeTestStatus } from "../../shared/desktop-api.js";
import { Sidebar } from "./components/Sidebar.js";
import { Topbar } from "./components/Topbar.js";
import type { PageId } from "./navigation.js";
import { AnnotationsPage } from "./pages/AnnotationsPage.js";
import { CustomScriptPage } from "./pages/CustomScriptPage.js";
import { Dashboard } from "./pages/Dashboard.js";
import { DatasetBrowserPage } from "./pages/DatasetBrowserPage.js";
import { ExperimentPage } from "./pages/ExperimentPage.js";
import { GeneratorPage } from "./pages/GeneratorPage.js";
import { JobQueuePage } from "./pages/JobQueuePage.js";
import { SettingsPage } from "./pages/SettingsPage.js";
import { TemplatesPage } from "./pages/TemplatesPage.js";

export function App(): React.JSX.Element {
  const [activePage, setActivePage] = useState<PageId>("dashboard");
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [blenderStatus, setBlenderStatus] = useState<BlenderStatus>({ state: "NOT_CHECKED", installation: null, message: "Waiting for Blender detection…" });
  const [runtimeTestStatus, setRuntimeTestStatus] = useState<RuntimeTestStatus>({ state: "IDLE", jobId: null, progressMessage: "Runtime verification has not run.", lastEvent: null, error: null, startedAt: null, finishedAt: null });
  const [experiment, setExperiment] = useState<ExperimentConfig | null>(null);
  const [experimentDirty, setExperimentDirty] = useState(false);
  const [datasetRun, setDatasetRun] = useState<DatasetRun | null>(null);
  const [scriptValidation, setScriptValidation] = useState<ScriptValidationStatus>({ state: "IDLE", jobId: null, progressMessage: "Script validation has not run.", lastEvent: null, error: null, recentOutput: [], scriptSha256: null, startedAt: null, finishedAt: null });

  useEffect(() => {
    let mounted = true;
    void window.physynth.getAppInfo().then((info) => mounted && setAppInfo(info));
    void window.physynth.getBlenderStatus().then(async (status) => {
      const resolved = status.state === "NOT_CHECKED" || status.state === "DETECTING" ? await window.physynth.detectBlender() : status;
      if (mounted) setBlenderStatus(resolved);
    });
    void window.physynth.getRuntimeTestStatus().then((status) => mounted && setRuntimeTestStatus(status));
    const unsubscribeRuntime = window.physynth.onRuntimeTestChanged((status) => mounted && setRuntimeTestStatus(status));
    void window.physynth.getDefaultExperiment().then((config) => mounted && setExperiment(config));
    void window.physynth.getDatasetRunStatus().then((run) => mounted && setDatasetRun(run));
    const unsubscribeDataset = window.physynth.onDatasetRunChanged((run) => mounted && setDatasetRun(run));
    void window.physynth.getScriptValidationStatus().then((status) => mounted && setScriptValidation(status));
    const unsubscribeScript = window.physynth.onScriptValidationChanged((status) => mounted && setScriptValidation(status));
    return () => {
      mounted = false;
      unsubscribeRuntime();
      unsubscribeDataset();
      unsubscribeScript();
    };
  }, []);

  const updateExperiment = (config: ExperimentConfig): void => {
    setExperiment(config);
    setExperimentDirty(true);
  };
  const blenderAvailable = blenderStatus.installation !== null && blenderStatus.installation.compatibility !== "UNSUPPORTED";
  const dirtyPage = ["generator", "templates", "configuration", "annotations"].includes(activePage);

  const experimentPage = experiment === null ? (
    <section className="empty-queue"><h3>Loading experiment…</h3><p>The validated default configuration is being prepared.</p></section>
  ) : activePage === "generator" ? (
    <GeneratorPage blenderAvailable={blenderAvailable} experiment={experiment} onChange={updateExperiment} onNavigate={setActivePage} run={datasetRun} />
  ) : activePage === "templates" ? (
    <TemplatesPage experiment={experiment} onChange={updateExperiment} onNavigate={setActivePage} />
  ) : activePage === "configuration" ? (
    <ExperimentPage config={experiment} dirty={experimentDirty} onChange={updateExperiment} onLoaded={(config) => { setExperiment(config); setExperimentDirty(false); }} onSaved={() => setExperimentDirty(false)} />
  ) : activePage === "annotations" ? (
    <AnnotationsPage experiment={experiment} onChange={updateExperiment} onNavigate={setActivePage} />
  ) : null;

  return (
    <div className="app-shell">
      <Sidebar activePage={activePage} onNavigate={setActivePage} />
      <main className="main-area">
        <Topbar activePage={activePage} appInfo={appInfo} dirty={dirtyPage && experimentDirty} />
        <div className="page-content">
          {activePage === "dashboard" ? (
            <Dashboard blenderStatus={blenderStatus} datasetRun={datasetRun} onBlenderStatusChange={setBlenderStatus} onNavigate={setActivePage} runtimeTestStatus={runtimeTestStatus} />
          ) : ["generator", "templates", "configuration", "annotations"].includes(activePage) ? (
            experimentPage
          ) : activePage === "jobs" ? (
            <JobQueuePage blenderAvailable={blenderAvailable} experiment={experiment} run={datasetRun} />
          ) : activePage === "script" ? (
            <CustomScriptPage blenderAvailable={blenderAvailable} validation={scriptValidation} onUseInExperiment={(document) => { if (experiment !== null) { setExperiment(associateCustomScript(experiment, document)); setExperimentDirty(true); setActivePage("configuration"); } }} />
          ) : activePage === "browser" ? (
            <DatasetBrowserPage />
          ) : (
            <SettingsPage appInfo={appInfo} blenderStatus={blenderStatus} onBlenderStatusChange={setBlenderStatus} runtimeTestStatus={runtimeTestStatus} />
          )}
        </div>
      </main>
    </div>
  );
}
