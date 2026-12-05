import { create } from "zustand";

export type SidePanel = "media" | "music" | "style";

interface WorkspaceState {
  importFailures: string[];
  isAddingMusic: boolean;
  mediaSelection: Set<string>;
  panel: null | SidePanel;
}

const PANEL_KEY = "workspace-panel";

export const useWorkspace = create<WorkspaceState>(() => ({
  importFailures: [],
  isAddingMusic: false,
  mediaSelection: new Set(),
  panel: readStoredPanel(),
}));

export function openPanel(panel: SidePanel): void {
  localStorage.setItem(PANEL_KEY, panel);
  useWorkspace.setState({ panel });
}

export function setMediaSelection(ids: Iterable<string>): void {
  useWorkspace.setState({ mediaSelection: new Set(ids) });
}

export function showNewMedia(photoIds: string[]): void {
  if (photoIds.length === 0) return;
  setMediaSelection(photoIds);
  openPanel("media");
}

export function togglePanel(panel: SidePanel): void {
  const next = useWorkspace.getState().panel === panel ? null : panel;
  localStorage.setItem(PANEL_KEY, next ?? "");
  useWorkspace.setState({ panel: next });
}

function readStoredPanel(): null | SidePanel {
  const stored = localStorage.getItem(PANEL_KEY);
  if (stored === "") return null;
  return stored === "music" || stored === "style" ? stored : "media";
}
