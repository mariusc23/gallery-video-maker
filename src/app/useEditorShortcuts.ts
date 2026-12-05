import { useEffect } from "react";

import { togglePlayback } from "@/components/Preview/playerBridge";
import { useGalleryStore } from "@/store/useGalleryStore";

import { isTextEntry } from "./keys";
import { focusNeighbourSlide } from "./slideNavigation";

export function useEditorShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTextEntry(event.target)) return;
      if (
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="menu"]'
        )
      ) {
        return;
      }
      const state = useGalleryStore.getState();
      const hasModifier = event.metaKey || event.ctrlKey || event.altKey;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
        if (state.slides.length === 0) return;
        event.preventDefault();
        state.selectAllSlides();
        return;
      }
      if (hasModifier) return;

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
          state.deleteSlides([...state.selectedSlideIds]);
          return;
        case "Escape":
          state.clearSelection();
          return;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

const KEY_CONTROLS =
  'select, [role="slider"], [role="radio"], [role="tab"], [role="combobox"]';
const CLICK_CONTROLS = 'button, a[href], [role="checkbox"], [role="option"]';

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
