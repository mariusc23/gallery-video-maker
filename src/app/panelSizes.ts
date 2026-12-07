export type PaneSide = "after" | "before";

export interface PaneSize {
  default: number;
  max: number;
  min: number;
}

export type SeparatorOrientation = "horizontal" | "vertical";

export interface WorkspaceLayout {
  inspectorCollapsed: boolean;
  inspectorWidth: number;
  panelWidth: number;
  timelineHeight: number;
}

export const PANEL_WIDTH: PaneSize = { default: 320, max: 480, min: 240 };
export const INSPECTOR_WIDTH: PaneSize = { default: 320, max: 480, min: 280 };
export const TIMELINE_HEIGHT: PaneSize = { default: 220, max: 640, min: 136 };

export const KEY_STEP = 16;
export const LARGE_KEY_STEP = 64;

const DEFAULT_LAYOUT: WorkspaceLayout = {
  inspectorCollapsed: false,
  inspectorWidth: INSPECTOR_WIDTH.default,
  panelWidth: PANEL_WIDTH.default,
  timelineHeight: TIMELINE_HEIGHT.default,
};

export function clampSize(size: number, limits: PaneSize): number {
  return Math.round(Math.min(limits.max, Math.max(limits.min, size)));
}

export function parseLayout(stored: null | string): WorkspaceLayout {
  let value: unknown;
  try {
    value = JSON.parse(stored ?? "null");
  } catch {
    return DEFAULT_LAYOUT;
  }
  if (typeof value !== "object" || value === null) return DEFAULT_LAYOUT;
  const layout = value as Partial<Record<keyof WorkspaceLayout, unknown>>;
  return {
    inspectorCollapsed: layout.inspectorCollapsed === true,
    inspectorWidth: storedSize(layout.inspectorWidth, INSPECTOR_WIDTH),
    panelWidth: storedSize(layout.panelWidth, PANEL_WIDTH),
    timelineHeight: storedSize(layout.timelineHeight, TIMELINE_HEIGHT),
  };
}

export function sizeAfterDrag({
  delta,
  limits,
  side,
  start,
}: {
  delta: number;
  limits: PaneSize;
  side: PaneSide;
  start: number;
}): number {
  return clampSize(start + (side === "before" ? delta : -delta), limits);
}

export function sizeAfterKey({
  key,
  limits,
  orientation,
  shiftKey,
  side,
  size,
}: {
  key: string;
  limits: PaneSize;
  orientation: SeparatorOrientation;
  shiftKey: boolean;
  side: PaneSide;
  size: number;
}): null | number {
  if (key === "Home") return limits.min;
  if (key === "End") return limits.max;
  const [back, forward] =
    orientation === "vertical"
      ? ["ArrowLeft", "ArrowRight"]
      : ["ArrowUp", "ArrowDown"];
  if (key !== back && key !== forward) return null;
  const step = shiftKey ? LARGE_KEY_STEP : KEY_STEP;
  const delta = key === forward ? step : -step;
  return sizeAfterDrag({ delta, limits, side, start: size });
}

function storedSize(value: unknown, limits: PaneSize): number {
  return typeof value === "number" && Number.isFinite(value)
    ? clampSize(value, limits)
    : limits.default;
}
