import type { AppInfo } from "../../../shared/desktop-api.js";
import { NAVIGATION_ITEMS, type PageId } from "../navigation.js";

interface TopbarProps {
  readonly activePage: PageId;
  readonly appInfo: AppInfo | null;
  readonly dirty?: boolean;
}

export function Topbar({
  activePage,
  appInfo,
  dirty = false,
}: TopbarProps): React.JSX.Element {
  const page = NAVIGATION_ITEMS.find((item) => item.id === activePage);

  return (
    <header className="topbar">
      <div>
        <span className="eyebrow">PhySynth Studio</span>
        <h1>{page?.label ?? "Dashboard"}{dirty ? " *" : ""}</h1>
      </div>
      <div className="topbar-meta">
        <span className="platform-chip">{appInfo?.platform ?? "desktop"}</span>
        <span className="version">v{appInfo?.version ?? "0.1.0"}</span>
        <div className="avatar" aria-label="Local researcher profile">PS</div>
      </div>
    </header>
  );
}
