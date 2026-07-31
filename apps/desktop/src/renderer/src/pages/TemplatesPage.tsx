import type { ExperimentConfig } from "../../../../../../packages/contracts/src/experiment.js";
import {
  PHYSICS_TEMPLATES,
  type PhysicsTemplateId,
} from "../../../../../../packages/contracts/src/templates.js";
import { Icon } from "../components/Icon.js";
import type { PageId } from "../navigation.js";

interface TemplatesPageProps {
  readonly experiment: ExperimentConfig;
  readonly onChange: (config: ExperimentConfig) => void;
  readonly onNavigate: (page: PageId) => void;
}

export function TemplatesPage({ experiment, onChange, onNavigate }: TemplatesPageProps): React.JSX.Element {
  const useTemplate = (templateId: PhysicsTemplateId): void => {
    const template = PHYSICS_TEMPLATES.find(({ id }) => id === templateId);
    if (template === undefined) return;
    onChange({
      ...experiment,
      source: {
        type: "BUILT_IN_TEMPLATE",
        templateId,
        templateVersion: template.version,
        parameters: {},
      },
      violation: {
        majorCategory: "TEMPORAL_CAUSAL",
        subtype: "EFFECT_BEFORE_CAUSE",
        timing: { mode: "TEMPORAL_RATIO", minPercent: 10, maxPercent: 15 },
      },
    });
    onNavigate("generator");
  };

  return (
    <div className="functional-page templates-page">
      <div className="page-toolbar">
        <div>
          <span className="section-kicker">Production-ready physics sources</span>
          <h2>Templates</h2>
          <p>Select a deterministic generator distribution with paired media and canonical annotations.</p>
        </div>
      </div>
      <section className="template-grid">
        {PHYSICS_TEMPLATES.map((template, index) => (
          <article className={"template-card" + (index === 0 ? " featured" : "")} key={template.id}>
            <div className="template-card-icon"><Icon name="spark" size={26} /></div>
            <span className="status-pill">Production ready</span>
            <h3>{template.name}</h3>
            <p>{template.shortDescription}</p>
            <ul>
              {template.focus.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <button className="primary-button" onClick={() => useTemplate(template.id)} type="button">
              Use {template.name}
            </button>
          </article>
        ))}
        <article className="template-card">
          <div className="template-card-icon"><Icon name="code" size={26} /></div>
          <span className="status-pill warning">Validation workflow</span>
          <h3>Custom Blender Python</h3>
          <p>Edit, hash, save, load, and validate trusted Blender scripts. Custom scripts remain validation-only for dataset generation.</p>
          <ul>
            <li>Monaco Python editor</li>
            <li>Blender-backed syntax and runtime validation</li>
            <li>SHA-256 identity stored with experiments</li>
          </ul>
          <button className="secondary-button" onClick={() => onNavigate("script")} type="button">Open Script Editor</button>
        </article>
      </section>
      <section className="capability-note">
        <Icon name="shield" size={20} />
        <div><strong>Complete generation contracts</strong><p>Every listed physics template produces deterministic correct/incorrect videos, frames, object tracks, physical parameters, temporal events, and pair-safe dataset records.</p></div>
      </section>
    </div>
  );
}