import type { AspectRatioId, CollageLayout, Photo, Slide } from "@/types";

import { COLLAGE_LAYOUTS, frameAspect, layoutsForAspect } from "@/data/layouts";
import { DEFAULT_SLOT_CROP } from "@/types";

import type { SlotLook } from "./slotBoxes";

import { getInitialSlotCrop, slotAspectRatio } from "./cropUtils";
import { moveMotion } from "./motionPresets";

const COUNTERPARTS: [string, string][] = [
  ["split-horizontal", "split-vertical"],
  ["side-by-side-large-left", "split-vertical-large-top"],
  ["side-by-side-large-right", "split-vertical-large-bottom"],
  ["grid-3-left", "grid-3-top"],
  ["grid-3-right", "grid-3-bottom"],
  ["grid-3-horizontal", "stack-3"],
  ["grid-4-horizontal", "grid-4"],
  ["grid-5", "grid-5-top"],
  ["grid-6", "grid-6-portrait"],
  ["grid-8", "grid-8-portrait"],
  ["grid-12", "grid-12-portrait"],
];

export function adaptSlidesToAspect(
  slides: Slide[],
  photos: Record<string, Photo>,
  aspectRatio: AspectRatioId,
  look: SlotLook
): Slide[] {
  const suitable = layoutsForAspect(aspectRatio);
  return slides.map((slide) => {
    const layout = COLLAGE_LAYOUTS.find((l) => l.id === slide.layoutId);
    if (!layout || layout.photoCount === 0) return slide;
    const target = suitable.includes(layout)
      ? layout
      : counterpartLayout(layout, suitable);
    return {
      ...slide,
      layoutId: target.id,
      slotCrops: slide.photoIds.map((photoId, index) => {
        const crop = slide.slotCrops?.[index] ?? DEFAULT_SLOT_CROP;
        const slot = target.slots[index];
        const photo = photos[photoId];
        if (!photo || !slot || !hasFaces(photo)) return crop;
        const { offsetX, offsetY } = getInitialSlotCrop(
          photo,
          slotAspectRatio(slot, frameAspect(aspectRatio), look)
        );
        const adapted = { ...crop, offsetX, offsetY };
        if (!crop.motion) return adapted;
        const motion = moveMotion(
          crop.motion,
          { crop, photo },
          { crop: adapted, photo }
        );
        return { ...adapted, motion };
      }),
    };
  });
}

export function layoutSuitsAspect(
  layoutId: string,
  aspectRatio: AspectRatioId
): boolean {
  return layoutsForAspect(aspectRatio).some((layout) => layout.id === layoutId);
}

function counterpartLayout(
  layout: CollageLayout,
  suitable: CollageLayout[]
): CollageLayout {
  const pair = COUNTERPARTS.find((ids) => ids.includes(layout.id));
  return (
    suitable.find((candidate) => pair?.includes(candidate.id)) ??
    suitable.find((candidate) => candidate.photoCount === layout.photoCount) ??
    layout
  );
}

function hasFaces(photo: Photo): boolean {
  return (
    (photo.faces?.length ?? 0) > 0 ||
    photo.faceCenter !== undefined ||
    photo.subject !== undefined
  );
}
