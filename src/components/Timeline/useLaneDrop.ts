import { useCallback, useState } from "react";

import type { SlideFrames } from "@/export/exportTimeline";
import type { Slide } from "@/types";

import { MEDIA_DRAG_TYPE, readDraggedMedia } from "@/app/dragTypes";
import { slideStartFrame } from "@/app/slideNavigation";
import { seekPlayer } from "@/components/Preview/playerBridge";
import { recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

import { xToFrame } from "./Track/trackGeometry";

const SLIDE_DRAG_TYPE = "application/x-gallery-slides";

interface LaneDropOptions {
  layout: SlideFrames[];
  pixelsPerSecond: number;
  pointerToX: (clientX: number) => number;
  slides: Slide[];
}

export function useLaneDrop({
  layout,
  pixelsPerSecond,
  pointerToX,
  slides,
}: LaneDropOptions) {
  const [gap, setGap] = useState<null | number>(null);
  const [isDraggingSlides, setIsDraggingSlides] = useState(false);

  const gapAt = (clientX: number): number => {
    const frame = xToFrame(pointerToX(clientX), pixelsPerSecond);
    const index = slides.findIndex(
      (slide, i) => frame < layout[i].startFrame + slide.duration / 2
    );
    return index === -1 ? slides.length : index;
  };

  const onDragOver = (event: React.DragEvent) => {
    const { types } = event.dataTransfer;
    const isSlide = types.includes(SLIDE_DRAG_TYPE);
    if (!isSlide && !types.includes(MEDIA_DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = isSlide ? "move" : "copy";
    const next = gapAt(event.clientX);
    if (next !== gap) setGap(next);
  };

  const onDragLeave = (event: React.DragEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setGap(null);
    }
  };

  const onDrop = (event: React.DragEvent) => {
    const target = gapAt(event.clientX);
    setGap(null);
    if (event.dataTransfer.types.includes(SLIDE_DRAG_TYPE)) {
      event.preventDefault();
      useGalleryStore.getState().reorderSelectedSlides(target);
      return;
    }
    const photoIds = readDraggedMedia(event.dataTransfer);
    if (photoIds.length === 0) return;
    event.preventDefault();
    insertMediaAt(photoIds, target);
  };

  const startSlideDrag = useCallback((event: React.DragEvent) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(SLIDE_DRAG_TYPE, "");
    setIsDraggingSlides(true);
  }, []);

  const endSlideDrag = useCallback(() => {
    setIsDraggingSlides(false);
    setGap(null);
  }, []);

  return {
    endSlideDrag,
    gap,
    isDraggingSlides,
    onDragLeave,
    onDragOver,
    onDrop,
    startSlideDrag,
  };
}

function insertMediaAt(photoIds: string[], gap: number): void {
  const store = useGalleryStore;
  let newIds: string[] = [];
  recordChange("Add media", () => {
    const before = store.getState().slides.length;
    store.getState().createSlidesAutoLayout(photoIds);
    newIds = store
      .getState()
      .slides.slice(before)
      .map((slide) => slide.id);
    if (newIds.length === 0) return;
    store.setState({
      currentSlideId: newIds[0],
      selectedSlideIds: new Set(newIds),
    });
    store.getState().reorderSelectedSlides(gap);
  });
  if (newIds.length > 0) {
    seekPlayer(slideStartFrame(store.getState().slides, newIds[0]));
  }
}
