import type { CaptionStyle, ProjectSettings } from "@/types";

import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import type { SliceCreator } from "./types";

import { recordChange } from "../history";

export interface SettingsSlice {
  settings: ProjectSettings;
  updateSettings: (updates: Partial<ProjectSettings>) => void;
}

export const createSettingsSlice: SliceCreator<SettingsSlice> = (set, get) => ({
  settings: DEFAULT_PROJECT_SETTINGS,

  updateSettings: (updates) =>
    recordChange(
      "Change project settings",
      () => set((state) => ({ settings: { ...state.settings, ...updates } })),
      { mergeKey: settingsMergeKey(get().settings, updates) }
    ),
});

// Each caption style field gets its own key, so that one undo step does not
// revert two different edits of the style.
function settingsMergeKey(
  settings: ProjectSettings,
  updates: Partial<ProjectSettings>
): string {
  const names = Object.keys(updates).flatMap((name) => {
    if (name !== "captionStyle" || !updates.captionStyle) return [name];
    const style = updates.captionStyle;
    return (Object.keys(style) as (keyof CaptionStyle)[])
      .filter((key) => style[key] !== settings.captionStyle[key])
      .map((key) => `captionStyle.${key}`);
  });
  return `settings:${names.sort().join(",")}`;
}
