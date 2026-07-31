import { useMemo, useState } from "react";
import type { ExperimentConfig } from "../../../../../../packages/contracts/src/experiment.js";
import { validateExperimentConfig } from "../../../../../../packages/contracts/src/experiment-validation.js";
import { Icon } from "../components/Icon.js";
import {
  AnnotationsSection,
  DatasetSection,
  ExperimentIdentitySection,
  RenderSection,
  SplitsExecutionOutputSection,
  VideoSection,
  ViolationSection,
} from "../components/experiment/ExperimentSections.js";

interface ExperimentPageProps {
  readonly config: ExperimentConfig;
  readonly dirty: boolean;
  readonly onChange: (config: ExperimentConfig) => void;
  readonly onLoaded: (config: ExperimentConfig) => void;
  readonly onSaved: () => void;
}

export function ExperimentPage({
  config,
  dirty,
  onChange,
  onLoaded,
  onSaved,
}: ExperimentPageProps): React.JSX.Element {
  const issues = useMemo(() => validateExperimentConfig(config), [config]);
  const [message, setMessage] = useState<string | null>(null);

  const save = async (): Promise<void> => {
    if (issues.length > 0) {
      setMessage("Fix the highlighted validation errors before saving.");
      return;
    }
    const result = await window.physynth.saveExperiment(config);
    if (result.ok) {
      if (result.filePath !== null) onSaved();
      setMessage(result.filePath === null ? "Save cancelled." : "Experiment saved.");
    } else {
      setMessage(`${result.code}: ${result.message}`);
    }
  };

  const load = async (): Promise<void> => {
    const result = await window.physynth.loadExperiment();
    if (result.ok) {
      onLoaded(result.config);
      setMessage("Experiment loaded and validated.");
    } else {
      setMessage(`${result.code}: ${result.message}`);
    }
  };

  return (
    <div className="experiment-page">
      <div className="page-toolbar">
        <div>
          <span className="section-kicker">M5 · versioned configuration</span>
          <h2>Experiment Configuration{dirty ? " *" : ""}</h2>
          <p>{issues.length === 0 ? "Configuration is valid." : `${issues.length} validation issue${issues.length === 1 ? "" : "s"} remaining.`}</p>
        </div>
        <div className="toolbar-actions">
          <button className="secondary-button" onClick={() => void load()} type="button">Load experiment</button>
          <button className="primary-button" disabled={issues.length > 0} onClick={() => void save()} type="button"><Icon name="check" size={16} />Save experiment</button>
        </div>
      </div>
      {message !== null && <div className="form-message">{message}</div>}
      <ExperimentIdentitySection config={config} issues={issues} update={onChange} />
      <DatasetSection config={config} issues={issues} update={onChange} />
      <VideoSection config={config} issues={issues} update={onChange} />
      <ViolationSection config={config} issues={issues} update={onChange} />
      <AnnotationsSection config={config} issues={issues} update={onChange} />
      <RenderSection config={config} issues={issues} update={onChange} />
      <SplitsExecutionOutputSection config={config} issues={issues} update={onChange} />
    </div>
  );
}
