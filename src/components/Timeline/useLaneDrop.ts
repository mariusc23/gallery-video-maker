import { useCallback, useEffect, useState } from "react";

import type { SlideFrames } from "@/export/exportTimeline";
import type { Slide } from "@/types";

import { MEDIA_DRAG_TYPE, readDraggedMedia } from "@/app/dragTypes";
import { slideStartFrame } from "@/app/slideNavigation";
import { seekPlayer } from "@/components/Preview/playerBridge";
import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

import { xToFrame } from "./Track/trackGeometry";

export interface SlotTarget {
  slideId: string;
  slotIndex: number;
}

const SLIDE_DRAG_TYPE = "application/x-gallery-slides";
// Near the edges of a slide, a drop goes between slides. In the middle, it
// goes into the slide.
const EDGE_SHARE = 0.25;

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
  const [slotTarget, setSlotTarget] = useState<null | SlotTarget>(null);

  // A drag that ends outside the lane, or that Esc cancels, does not always
  // send dragleave to the lane.
  useEffect(() => {
    const clear = () => {
      setGap(null);
      setSlotTarget(null);
    };
    window.addEventListener("dragend", clear);
    window.addEventListener("drop", clear);
    return () => {
      window.removeEventListener("dragend", clear);
      window.removeEventListener("drop", clear);
    };
  }, []);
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
    const slot = isSlide ? null : slotTargetAt(event, slides);
    if (
      slot?.slideId !== slotTarget?.slideId ||
      slot?.slotIndex !== slotTarget?.slotIndex
    ) {
      setSlotTarget(slot);
    }
    const next = slot ? null : gapAt(event.clientX);
    if (next !== gap) setGap(next);
  };

  const onDragLeave = (event: React.DragEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setGap(null);
      setSlotTarget(null);
    }
  };

  const onDrop = (event: React.DragEvent) => {
    const target = gapAt(event.clientX);
    const slot = slotTargetAt(event, slides);
    setGap(null);
    setSlotTarget(null);
    if (event.dataTransfer.types.includes(SLIDE_DRAG_TYPE)) {
      event.preventDefault();
      useGalleryStore.getState().reorderSelectedSlides(target);
      return;
    }
    const photoIds = readDraggedMedia(event.dataTransfer);
    if (photoIds.length === 0) return;
    event.preventDefault();
    if (slot) placeMediaFrom(slot, photoIds);
    else insertMediaAt(photoIds, target);
  };

  const startSlideDrag = useCallback((event: React.DragEvent) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(SLIDE_DRAG_TYPE, "");
    setIsDraggingSlides(true);
  }, []);

  const endSlideDrag = useCallback(() => {
    setIsDraggingSlides(false);
    setGap(null);
    setSlotTarget(null);
  }, []);

  return {
    endSlideDrag,
    gap,
    isDraggingSlides,
    onDragLeave,
    onDragOver,
    onDrop,
    slotTarget,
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

// The first item goes into the target slot and the next items into the slots
// after it. Items that do not fit become new slides after the slide.
function placeMediaFrom(target: SlotTarget, photoIds: string[]): void {
  const store = useGalleryStore;
  const slide = store.getState().slides.find((s) => s.id === target.slideId);
  if (!slide) return;
  const slotCount = slide.photoIds.length;
  const placed = photoIds.slice(0, slotCount - target.slotIndex);
  const rest = photoIds.slice(placed.length);
  recordChange(placed.length === 1 ? "Replace media" : "Add media", () => {
    placed.forEach((photoId, offset) =>
      store
        .getState()
        .placeMediaInSlot(slide.id, target.slotIndex + offset, photoId)
    );
    store.setState({
      currentSlideId: slide.id,
      selectedSlideIds: new Set([slide.id]),
    });
    if (rest.length > 0) {
      const index = store.getState().slides.findIndex((s) => s.id === slide.id);
      insertMediaAt(rest, index + 1);
    }
  });
  seekPlayer(slideStartFrame(store.getState().slides, slide.id));
}

function slotTargetAt(
  event: React.DragEvent,
  slides: Slide[]
): null | SlotTarget {
  const target = event.target as Element | null;
  const block = target?.closest<HTMLElement>("[data-slide-id]");
  const slide = slides.find((s) => s.id === block?.dataset.slideId);
  if (!block || !slide) return null;
  const slotCount =
    COLLAGE_LAYOUTS.find((layout) => layout.id === slide.layoutId)?.slots
      .length ?? 0;
  if (slotCount === 0) return null;
  const rect = block.getBoundingClientRect();
  const share = (event.clientX - rect.left) / rect.width;
  if (share < EDGE_SHARE || share > 1 - EDGE_SHARE) return null;
  const slotElement = target?.closest<HTMLElement>("[data-slot-index]");
  if (slotElement) {
    return {
      slideId: slide.id,
      slotIndex: Number(slotElement.dataset.slotIndex),
    };
  }
  const empty = slide.photoIds.findIndex((id) => !id);
  return { slideId: slide.id, slotIndex: empty === -1 ? 0 : empty };
}
