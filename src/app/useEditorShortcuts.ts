import { useEffect } from "react";

import { openShortcuts } from "@/app/shortcutList";
import { togglePlayback } from "@/components/Preview/playerBridge";
import { useGalleryStore } from "@/store/useGalleryStore";

import { isTextEntry } from "./keys";
import { deleteSlidesWithToast, duplicateSelectedSlides } from "./slideActions";
import { focusEdge, focusNeighbourSlide, stepFrames } from "./slideNavigation";

// A toast has the dialog role, but it does not block the editor.
const OVERLAYS =
  '[role="dialog"]:not([data-slot="toast"]), [role="alertdialog"]:not([data-slot="toast"]), [role="menu"], [data-slot="select-content"][data-open]';

export function useEditorShortcuts(): void {
  useEffect(() => {
    // An overlay closes on Esc before the event gets to the window. Thus look
    // for it in the capture phase, or the same Esc also clears the selection.
    let hasOverlay = false;
    const onKeyDownCapture = () => {
      hasOverlay = document.querySelector(OVERLAYS) !== null;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTextEntry(event.target)) return;
      if (hasOverlay) return;
      const state = useGalleryStore.getState();
      const hasModifier = event.metaKey || event.ctrlKey || event.altKey;

      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        event.key.toLowerCase() === "d"
      ) {
        event.preventDefault();
        duplicateSelectedSlides();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
        if (state.slides.length === 0) return;
        event.preventDefault();
        state.selectAllSlides();
        return;
      }
      if (hasModifier) return;

      if (event.key === "?") {
        event.preventDefault();
        openShortcuts();
        return;
      }
      if (
        event.key === "," ||
        event.key === "." ||
        (event.shiftKey &&
          (event.key === "ArrowLeft" || event.key === "ArrowRight"))
      ) {
        if (isOwnKeyTarget(event.target)) return;
        event.preventDefault();
        stepFrames(event.key === "," || event.key === "ArrowLeft" ? -1 : 1);
        return;
      }

      switch (event.key) {
        case " ":
          if (isOwnKeyTarget(event.target)) return;
          event.preventDefault();
          togglePlayback();
          return;
        case "ArrowLeft":
        case "ArrowRight":
          if (isOwnKeyTarget(event.target)) return;
          event.preventDefault();
          focusNeighbourSlide(event.key === "ArrowLeft" ? -1 : 1);
          return;
        case "Backspace":
        case "Delete":
          if (state.selectedSlideIds.size === 0) return;
          event.preventDefault();
          deleteSlidesWithToast([...state.selectedSlideIds]);
          return;
        case "End":
        case "Home":
          if (isOwnKeyTarget(event.target)) return;
          event.preventDefault();
          focusEdge(event.key === "Home" ? "start" : "end");
          return;
        case "Escape":
          state.clearSelection();
          return;
      }
    };
    window.addEventListener("keydown", onKeyDownCapture, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDownCapture, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
}

const KEY_CONTROLS =
  'select, input[type="range"], [role="radio"], [role="tab"], [role="combobox"]';
const CLICK_CONTROLS =
  'button, a[href], input[type="radio"], [role="checkbox"], [role="switch"], [role="option"]';

// Sliders and similar controls always use Space and the arrow keys. A button
// uses them only when it has keyboard focus, so a mouse click on a toolbar
// button does not stop Space from playing the video.
function isOwnKeyTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest(KEY_CONTROLS)) return true;
  return (
    target.closest(CLICK_CONTROLS) !== null && target.matches(":focus-visible")
  );
}
