import { create } from "zustand";

import { MOD_KEY, SHIFT_KEY } from "./keys";

export const SHORTCUT_GROUPS: {
  shortcuts: [string, string][];
  title: string;
}[] = [
  {
    shortcuts: [
      ["Space", "Play or pause"],
      ["Home / End", "Go to the start or the end"],
      [`, .  or  ${SHIFT_KEY}← →`, "Step one frame back or forward"],
      ["← →", "Previous or next slide"],
    ],
    title: "Playback",
  },
  {
    shortcuts: [
      ["Shift-click", "Select a range of slides"],
      [`${MOD_KEY}A`, "Select all slides, or all media in the library"],
      [`${MOD_KEY}D`, "Duplicate the selected slides"],
      ["Delete", "Delete the selected slides or media"],
      ["Esc", "Clear the selection"],
    ],
    title: "Editing",
  },
  {
    shortcuts: [
      [`${MOD_KEY}Z`, "Undo"],
      [`${SHIFT_KEY}${MOD_KEY}Z`, "Redo"],
      [`${MOD_KEY}S`, "Save"],
      [`${MOD_KEY}O`, "Open a project"],
      ["?", "Show these shortcuts"],
    ],
    title: "Project",
  },
];

export const useShortcutsDialog = create<{ open: boolean }>(() => ({
  open: false,
}));

export function openShortcuts(): void {
  useShortcutsDialog.setState({ open: true });
}
