import { create } from "zustand";

import { parseLayout, type WorkspaceLayout } from "./panelSizes";

export type PaneSizeKey = "inspectorWidth" | "panelWidth" | "timelineHeight";

export type SidePanel = "media" | "music" | "style";

interface WorkspaceState extends WorkspaceLayout {
  importFailures: string[];
  isAddingMusic: boolean;
  isNarrowInspectorOpen: boolean;
  mediaSelection: Set<string>;
  panel: null | SidePanel;
}

export const WIDE_WORKSPACE_QUERY = "(min-width: 80rem)";

const PANEL_KEY = "workspace-panel";
const LAYOUT_KEY = "workspace-layout";

export const useWorkspace = create<WorkspaceState>(() => ({
  ...parseLayout(localStorage.getItem(LAYOUT_KEY)),
  importFailures: [],
  isAddingMusic: false,
  isNarrowInspectorOpen: false,
  mediaSelection: new Set(),
  panel: readStoredPanel(),
}));

export function openPanel(panel: SidePanel): void {
  localStorage.setItem(PANEL_KEY, panel);
  useWorkspace.setState({ panel });
}

export function resizePane(key: PaneSizeKey, size: number): void {
  updateLayout({ [key]: size });
}

export function setMediaSelection(ids: Iterable<string>): void {
  useWorkspace.setState({ mediaSelection: new Set(ids) });
}

export function setNarrowInspectorOpen(isOpen: boolean): void {
  useWorkspace.setState({ isNarrowInspectorOpen: isOpen });
}

export function showNewMedia(photoIds: string[]): void {
  if (photoIds.length === 0) return;
  setMediaSelection(photoIds);
  openPanel("media");
}

export function toggleInspector(): void {
  const state = useWorkspace.getState();
  if (isWideWorkspace()) {
    updateLayout({ inspectorCollapsed: !state.inspectorCollapsed });
  } else {
    setNarrowInspectorOpen(!state.isNarrowInspectorOpen);
  }
}

export function togglePanel(panel: SidePanel): void {
  const next = useWorkspace.getState().panel === panel ? null : panel;
  localStorage.setItem(PANEL_KEY, next ?? "");
  useWorkspace.setState({ panel: next });
}

function isWideWorkspace(): boolean {
  return window.matchMedia(WIDE_WORKSPACE_QUERY).matches;
}

function readStoredPanel(): null | SidePanel {
  const stored = localStorage.getItem(PANEL_KEY);
  if (stored === "") return null;
  return stored === "music" || stored === "style" ? stored : "media";
}

function updateLayout(change: Partial<WorkspaceLayout>): void {
  useWorkspace.setState(change);
  const { inspectorCollapsed, inspectorWidth, panelWidth, timelineHeight } =
    useWorkspace.getState();
  localStorage.setItem(
    LAYOUT_KEY,
    JSON.stringify({
      inspectorCollapsed,
      inspectorWidth,
      panelWidth,
      timelineHeight,
    } satisfies WorkspaceLayout)
  );
}
