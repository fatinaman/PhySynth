import { Icon } from "./Icon.js";
import { NAVIGATION_ITEMS, type PageId } from "../navigation.js";

interface SidebarProps {
  readonly activePage: PageId;
  readonly onNavigate: (page: PageId) => void;
}

export function Sidebar({
  activePage,
  onNavigate,
}: SidebarProps): React.JSX.Element {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Icon name="flask" size={22} /></div>
        <div>
          <strong>PhySynth</strong>
          <span>Research Studio</span>
        </div>
      </div>

      <nav aria-label="Primary navigation">
        <p className="nav-label">Workspace</p>
        {NAVIGATION_ITEMS.map((item) => (
          <button
            className={activePage === item.id ? "nav-item active" : "nav-item"}
            key={item.id}
            onClick={() => onNavigate(item.id)}
            type="button"
          >
            <Icon name={item.icon} size={19} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="foundation-badge">
          <span className="foundation-dot" />
          <div>
            <strong>M1 Foundation</strong>
            <span>Interface ready</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
