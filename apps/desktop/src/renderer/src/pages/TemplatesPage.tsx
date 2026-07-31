import type { ExperimentConfig } from "../../../../../../packages/contracts/src/experiment.js";
import { Icon } from "../components/Icon.js";
import type { PageId } from "../navigation.js";

interface TemplatesPageProps {
  readonly experiment: ExperimentConfig;
  readonly onChange: (config: ExperimentConfig) => void;
  readonly onNavigate: (page: PageId) => void;
}

export function TemplatesPage({ experiment, onChange, onNavigate }: TemplatesPageProps): React.JSX.Element {
  const useRandomCollision = (): void => {
    onChange({
      ...experiment,
      source: {
        type: "BUILT_IN_TEMPLATE",
        templateId: "RANDOM_COLLISION",
        templateVersion: "1.0.0",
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
          <span className="section-kicker">Supported generation sources</span>
          <h2>Templates</h2>
          <p>Select a generator with a defined reproducibility and annotation contract.</p>
        </div>
      </div>
      <section className="template-grid">
        <article className="template-card featured">
          <div className="template-card-icon"><Icon name="spark" size={26} /></div>
          <span className="status-pill">Production ready</span>
          <h3>Random Collision</h3>
          <p>Creates deterministic correct/incorrect collision pairs with an effect-before-cause temporal violation.</p>
          <ul>
            <li>Playable H.264 video and PNG frames</li>
            <li>Stable object IDs, transforms, velocities, boxes, and tracks</li>
            <li>Canonical events, causal relationships, and pair-safe splits</li>
          </ul>
          <button className="primary-button" onClick={useRandomCollision} type="button">Use Random Collision</button>
        </article>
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
        <div><strong>Why only one real template?</strong><p>PhySynth lists only generators that implement the complete paired-media and annotation contract. Unsupported generators are not presented as if they work.</p></div>
      </section>
    </div>
  );
}
