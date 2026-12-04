import { useEffect } from "react";

export interface Shortcuts {
  open: () => void;
  save: (options: { saveAs: boolean }) => void;
}

export function useShortcuts({ open, save }: Shortcuts): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        save({ saveAs: event.shiftKey });
      } else if (key === "o" && !event.shiftKey) {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, save]);
}
