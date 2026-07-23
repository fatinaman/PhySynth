import { Icon } from "../components/Icon.js";
import { NAVIGATION_ITEMS, type PageId } from "../navigation.js";

interface PlaceholderPageProps {
  readonly page: Exclude<PageId, "dashboard">;
}

const milestoneByPage: Readonly<Record<Exclude<PageId, "dashboard">, string>> = {
  generator: "M5–M9",
  templates: "M8",
  script: "M4",
  configuration: "M5",
  annotations: "M10",
  jobs: "M7",
  browser: "M14",
  settings: "M2",
};

export function PlaceholderPage({
  page,
}: PlaceholderPageProps): React.JSX.Element {
  const item = NAVIGATION_ITEMS.find((candidate) => candidate.id === page);

  return (
    <section className="placeholder-page">
      <div className="placeholder-icon"><Icon name={item?.icon ?? "grid"} size={34} /></div>
      <span className="section-kicker">Planned for {milestoneByPage[page]}</span>
      <h2>{item?.label}</h2>
      <p>
        This workspace is present in the navigation architecture. Its functional
        implementation is intentionally deferred to the milestone shown above.
      </p>
      <div className="boundary-note">
        <Icon name="shield" size={18} />
        M1 establishes secure application boundaries without faking later features.
      </div>
    </section>
  );
}
