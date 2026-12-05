import type { Photo, Slide, SlotCropConfig, SlotMotion } from "@/types";

import { COLLAGE_LAYOUTS } from "@/data/layouts";

import { getSlotCropConfig } from "./cropUtils";
import { faceMotion } from "./faceMotion";
import { createSlotMotion, type MotionPreset } from "./motionPresets";
import { slotBoxes, type SlotLook } from "./slotBoxes";

export type MotionDirection =
  "faces" | "panDown" | "panLeft" | "panRight" | "panUp" | "zoomIn" | "zoomOut";

export const MOTION_DIRECTIONS: { label: string; value: MotionDirection }[] = [
  { label: "Zoom in", value: "zoomIn" },
  { label: "Zoom out", value: "zoomOut" },
  { label: "Toward faces", value: "faces" },
  { label: "Pan left", value: "panLeft" },
  { label: "Pan right", value: "panRight" },
  { label: "Pan up", value: "panUp" },
  { label: "Pan down", value: "panDown" },
];

const PLAIN_SLOTS: SlotLook = { collageGap: 0, cornerRadius: 0 };
const ZOOM_SCALE = 1.25;
// Panning needs room on both axes, even where the cover crop fits exactly.
const PAN_SCALE = 1.15;

// Variants alternate over every filled slot in timeline order, so that
// neighbouring photos move in opposite directions.
export function applyMotionToSlides(
  slides: Slide[],
  photos: Record<string, Photo>,
  preset: MotionPreset,
  frameAspect = 16 / 9,
  look: SlotLook = PLAIN_SLOTS
): Slide[] {
  let variant = 0;
  return slides.map((slide) => ({
    ...slide,
    slotCrops: slide.photoIds.map((photoId, index) => {
      const crop = getSlotCropConfig(slide.slotCrops, index);
      const photo = photos[photoId];
      if (!photo) return crop;
      const motion = createSlotMotion(
        preset,
        crop,
        photo,
        variant++,
        slideSlotAspect(slide, index, frameAspect, look)
      );
      return { ...crop, motion };
    }),
  }));
}

export function directedMotion(
  direction: MotionDirection,
  crop: SlotCropConfig,
  photo: Photo | undefined,
  slotAspect = 16 / 9
): SlotMotion {
  const wide = { offsetX: crop.offsetX, offsetY: crop.offsetY, scale: 1 };
  const close = { ...wide, scale: ZOOM_SCALE };
  const pan = (
    from: { x: number; y: number },
    to: { x: number; y: number }
  ) => ({
    end: { offsetX: to.x, offsetY: to.y, scale: PAN_SCALE },
    start: { offsetX: from.x, offsetY: from.y, scale: PAN_SCALE },
  });
  switch (direction) {
    case "faces":
      return faceMotion(crop, photo, slotAspect, 0);
    case "panDown":
      return pan({ x: crop.offsetX, y: -1 }, { x: crop.offsetX, y: 1 });
    case "panLeft":
      return pan({ x: 1, y: crop.offsetY }, { x: -1, y: crop.offsetY });
    case "panRight":
      return pan({ x: -1, y: crop.offsetY }, { x: 1, y: crop.offsetY });
    case "panUp":
      return pan({ x: crop.offsetX, y: 1 }, { x: crop.offsetX, y: -1 });
    case "zoomIn":
      return { end: close, start: wide };
    case "zoomOut":
      return { end: wide, start: close };
  }
}

export function slideSlotAspect(
  slide: Pick<Slide, "layoutId">,
  slotIndex: number,
  frameAspect: number,
  look: SlotLook = PLAIN_SLOTS
): number {
  const layout = COLLAGE_LAYOUTS.find((l) => l.id === slide.layoutId);
  const box =
    layout &&
    slotBoxes(layout, { height: 1000, width: 1000 * frameAspect }, look)[
      slotIndex
    ];
  return box ? box.rect.width / box.rect.height : frameAspect;
}
