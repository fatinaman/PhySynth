import { useMemo } from "react";
import type { ExperimentConfig } from "../../../../../../packages/contracts/src/experiment.js";
import { validateExperimentConfig } from "../../../../../../packages/contracts/src/experiment-validation.js";
import { AnnotationsSection, ViolationSection } from "../components/experiment/ExperimentSections.js";
import type { PageId } from "../navigation.js";

interface AnnotationsPageProps {
  readonly experiment: ExperimentConfig;
  readonly onChange: (config: ExperimentConfig) => void;
  readonly onNavigate: (page: PageId) => void;
}

export function AnnotationsPage({ experiment, onChange, onNavigate }: AnnotationsPageProps): React.JSX.Element {
  const issues = useMemo(() => validateExperimentConfig(experiment), [experiment]);
  const relevantIssues = issues.filter((issue) => issue.path.startsWith("violation") || issue.path.startsWith("annotations"));
  return (
    <div className="functional-page annotations-page">
      <div className="page-toolbar">
        <div>
          <span className="section-kicker">Canonical ground truth</span>
          <h2>Annotations</h2>
          <p>Configure physics labels, temporal evidence, and frame-level research metadata.</p>
        </div>
        <div className="toolbar-actions">
          <button className="secondary-button" onClick={() => onNavigate("configuration")} type="button">Full configuration</button>
          <button className="primary-button" disabled={relevantIssues.length > 0} onClick={() => onNavigate("generator")} type="button">Continue to Generator</button>
        </div>
      </div>
      {relevantIssues.length > 0 && <div className="form-message error-message">{relevantIssues.length} annotation configuration issue{relevantIssues.length === 1 ? "" : "s"} must be resolved.</div>}
      <ViolationSection config={experiment} issues={issues} update={onChange} />
      <AnnotationsSection config={experiment} issues={issues} update={onChange} />
      <section className="annotation-help-grid">
        <div><strong>Pair-level labels</strong><p>Validity, category, subtype, timing, causal events, reproducibility, and render settings.</p></div>
        <div><strong>Frame-level truth</strong><p>Stable object identity, transforms, velocities, visibility, bounding boxes, and tracks.</p></div>
        <div><strong>Canonical first</strong><p>Published pairs must pass the canonical validator before they enter the manifest.</p></div>
      </section>
    </div>
  );
}
