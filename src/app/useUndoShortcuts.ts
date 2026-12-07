import { useEffect } from "react";

import { isTextEntry } from "@/app/keys";
import { showToast } from "@/app/toasts";
import { redo, undo, useHistoryStore } from "@/store/history";

export function useUndoShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (isTextEntry(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === "z") {
        event.preventDefault();
        if (event.shiftKey) redoWithToast();
        else undoWithToast();
      } else if (key === "y" && event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        redoWithToast();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

function redoWithToast(): void {
  const label = useHistoryStore.getState().redoLabel;
  if (!label) return;
  redo();
  showToast(`Redone: ${label}`);
}

function undoWithToast(): void {
  const label = useHistoryStore.getState().undoLabel;
  if (!label) return;
  undo();
  showToast(`Undone: ${label}`, { label: "Redo", onClick: redo });
}
