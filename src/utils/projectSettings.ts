import type { AspectRatioId, CaptionStyle, ProjectSettings } from "@/types";

import { DEFAULT_PROJECT_SETTINGS } from "@/types";

const ASPECT_RATIOS: AspectRatioId[] = ["1:1", "9:16", "16:9"];

export function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

// Settings come from project files and autosave, which can be old or damaged.
export function resolveSettings(input: unknown): ProjectSettings {
  const settings = isRecord(input) ? input : {};
  const style = isRecord(settings.captionStyle) ? settings.captionStyle : {};
  const defaults = DEFAULT_PROJECT_SETTINGS.captionStyle;
  const captionStyle: CaptionStyle = {
    ...defaults,
    ...style,
    color: stringOr(style.color, defaults.color),
    fontFamily: stringOr(style.fontFamily, defaults.fontFamily),
    scale: finiteOr(style.scale, defaults.scale),
    shadow: typeof style.shadow === "boolean" ? style.shadow : defaults.shadow,
  };
  return {
    ...DEFAULT_PROJECT_SETTINGS,
    ...settings,
    aspectRatio: ASPECT_RATIOS.includes(settings.aspectRatio as AspectRatioId)
      ? (settings.aspectRatio as AspectRatioId)
      : DEFAULT_PROJECT_SETTINGS.aspectRatio,
    backgroundColor: stringOr(
      settings.backgroundColor,
      DEFAULT_PROJECT_SETTINGS.backgroundColor
    ),
    captionStyle,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === "string" && value !== "" ? value : fallback;
}
