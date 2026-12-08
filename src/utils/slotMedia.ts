import type { Photo, ProjectSettings, Slide } from "@/types";

import { COLLAGE_LAYOUTS, frameAspect } from "@/data/layouts";
import { DEFAULT_SLOT_CROP } from "@/types";

import { isVideo } from "./clipTiming";
import { getInitialSlotCrop, getSlotCropConfig } from "./cropUtils";
import { slideSlotAspect } from "./motionEditing";
import { moveMotion } from "./motionPresets";
import { withSlotCrop } from "./slideEdits";

// The new media gets a crop for its slot. Motion moves to the new media, so
// that the slot keeps the same kind of movement.
export function withMediaInSlot(
  slide: Slide,
  slotIndex: number,
  photoId: string,
  photos: Record<string, Photo>,
  settings: Pick<ProjectSettings, "aspectRatio" | "collageGap" | "cornerRadius">
): Slide {
  const photo = photos[photoId];
  if (!photo) return slide;
  const photoIds = [...slide.photoIds];
  photoIds[slotIndex] = photoId;
  const hasSlot = COLLAGE_LAYOUTS.some(
    (layout) =>
      layout.id === slide.layoutId && layout.slots[slotIndex] !== undefined
  );
  const crop = hasSlot
    ? getInitialSlotCrop(
        photo,
        slideSlotAspect(
          slide,
          slotIndex,
          frameAspect(settings.aspectRatio),
          settings
        )
      )
    : DEFAULT_SLOT_CROP;
  const previous = getSlotCropConfig(slide.slotCrops, slotIndex);
  const motion =
    previous.motion && !isVideo(photo)
      ? moveMotion(
          previous.motion,
          { crop: previous, photo: photos[slide.photoIds[slotIndex]] },
          { crop, photo }
        )
      : undefined;
  return withSlotCrop({ ...slide, photoIds }, slotIndex, {
    ...crop,
    motion,
    muted: undefined,
    scale: undefined,
    speed: undefined,
    trimEnd: undefined,
    trimStart: undefined,
  });
}
