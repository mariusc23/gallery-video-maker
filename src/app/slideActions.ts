import { seekPlayer } from "@/components/Preview/playerBridge";
import { useGalleryStore } from "@/store/useGalleryStore";

import { notifyChange } from "./notify";
import { focusSlide, slideStartFrame } from "./slideNavigation";

export function addTitleSlide(
  anchorSlideId: null | string,
  place: "after" | "before" = "after"
): void {
  const id = useGalleryStore
    .getState()
    .insertTitleSlide(anchorSlideId, undefined, place);
  focusSlide(id);
}

export function deleteSlidesWithToast(slideIds: string[]): void {
  if (slideIds.length === 0) return;
  useGalleryStore.getState().deleteSlides(slideIds);
  notifyChange(
    slideIds.length === 1
      ? "Slide deleted"
      : `${slideIds.length} slides deleted`
  );
  const { currentSlideId, slides } = useGalleryStore.getState();
  if (currentSlideId) seekPlayer(slideStartFrame(slides, currentSlideId));
}

export function duplicateSelectedSlides(): void {
  const state = useGalleryStore.getState();
  const slideIds =
    state.selectedSlideIds.size > 0
      ? [...state.selectedSlideIds]
      : state.currentSlideId
        ? [state.currentSlideId]
        : [];
  if (slideIds.length === 0) return;
  const copyIds = state.duplicateSlides(slideIds);
  if (copyIds.length === 0) return;
  seekPlayer(slideStartFrame(useGalleryStore.getState().slides, copyIds[0]));
  notifyChange(
    copyIds.length === 1
      ? "Slide duplicated"
      : `${copyIds.length} slides duplicated`
  );
}
