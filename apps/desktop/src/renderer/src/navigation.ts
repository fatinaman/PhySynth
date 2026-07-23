export const NAVIGATION_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: "grid" },
  { id: "generator", label: "Generator", icon: "spark" },
  { id: "templates", label: "Templates", icon: "layers" },
  { id: "script", label: "Custom Script", icon: "code" },
  { id: "configuration", label: "Experiment Config", icon: "sliders" },
  { id: "annotations", label: "Annotations", icon: "tag" },
  { id: "jobs", label: "Job Queue", icon: "queue" },
  { id: "browser", label: "Dataset Browser", icon: "folder" },
  { id: "settings", label: "Settings", icon: "settings" },
] as const;

export type PageId = (typeof NAVIGATION_ITEMS)[number]["id"];
