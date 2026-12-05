import type { Slide } from "@/types";

import { seekPlayer } from "@/components/Preview/playerBridge";
import { useGalleryStore } from "@/store/useGalleryStore";

export function focusFirstSlideFrom(index: number): void {
  const slide = useGalleryStore.getState().slides[index];
  if (slide) focusSlide(slide.id);
}

export function focusNeighbourSlide(offset: -1 | 1): void {
  const { currentSlideId, slides } = useGalleryStore.getState();
  if (slides.length === 0) return;
  const index = slides.findIndex((slide) => slide.id === currentSlideId);
  const next =
    index === -1
      ? offset === 1
        ? 0
        : slides.length - 1
      : Math.min(slides.length - 1, Math.max(0, index + offset));
  focusSlide(slides[next].id);
}

export function focusSlide(slideId: string): void {
  const { selectSlide, slides } = useGalleryStore.getState();
  selectSlide(slideId, false);
  seekPlayer(slideStartFrame(slides, slideId));
}

export function slideStartFrame(slides: Slide[], slideId: string): number {
  let startFrame = 0;
  for (const slide of slides) {
    if (slide.id === slideId) return startFrame;
    startFrame += slide.duration;
  }
  return startFrame;
}
