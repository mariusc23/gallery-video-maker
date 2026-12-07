import type {
  MotionFrame,
  Photo,
  ProjectSettings,
  Slide,
  SlotCropConfig,
  SlotMotion,
} from "@/types";

import { frameAspect } from "@/data/layouts";
import { findTheme } from "@/data/themes";

import { getInitialSlotCrop, getSlotCropConfig } from "./cropUtils";
import { slideSlotAspect, slideSlotShare } from "./motionEditing";
import {
  createSlotMotion,
  type MotionPreset,
  moveMotion,
} from "./motionPresets";

export type Subject = NonNullable<Photo["subject"]>;

interface SubjectDocument {
  photos: Record<string, Photo>;
  settings: ProjectSettings;
  slides: Slide[];
}

// A crop or a motion that was made from the old subject is made again from
// the new one. Values set by hand stay, except where they point at the old
// subject.
export function withPhotoSubject(
  document: SubjectDocument,
  photoId: string,
  subject: Subject | undefined
): Pick<SubjectDocument, "photos" | "slides"> {
  const before = document.photos[photoId];
  if (!before) return document;
  const after: Photo = { ...before, subject };
  const preset = findTheme(document.settings.themeId)?.motion;
  const aspect = frameAspect(document.settings.aspectRatio);
  const slides = document.slides.map((slide) => {
    if (!slide.photoIds.includes(photoId)) return slide;
    return {
      ...slide,
      slotCrops: slide.photoIds.map((id, slot) => {
        const crop = getSlotCropConfig(slide.slotCrops, slot);
        if (id !== photoId) return crop;
        return retargetSlot(crop, {
          after,
          before,
          preset,
          share: slideSlotShare(slide, slot),
          slotAspect: slideSlotAspect(slide, slot, aspect, document.settings),
        });
      }),
    };
  });
  return { photos: { ...document.photos, [photoId]: after }, slides };
}

function retargetSlot(
  crop: SlotCropConfig,
  {
    after,
    before,
    preset,
    share,
    slotAspect,
  }: {
    after: Photo;
    before: Photo;
    preset: MotionPreset | undefined;
    share: number;
    slotAspect: number;
  }
): SlotCropConfig {
  const initialBefore = getInitialSlotCrop(before, slotAspect);
  const initialAfter = getInitialSlotCrop(after, slotAspect);
  const moved =
    crop.offsetX === initialBefore.offsetX &&
    crop.offsetY === initialBefore.offsetY
      ? {
          ...crop,
          offsetX: initialAfter.offsetX,
          offsetY: initialAfter.offsetY,
        }
      : crop;
  if (!crop.motion) return moved;
  for (const variant of [0, 1]) {
    if (!preset) break;
    const made = createSlotMotion(
      preset,
      crop,
      before,
      variant,
      slotAspect,
      share
    );
    if (made && sameMotion(made, crop.motion)) {
      return {
        ...moved,
        motion: createSlotMotion(
          preset,
          moved,
          after,
          variant,
          slotAspect,
          share
        ),
      };
    }
  }
  return {
    ...moved,
    motion: moveMotion(
      crop.motion,
      { crop, photo: before },
      { crop: moved, photo: after }
    ),
  };
}

function sameFrame(a: MotionFrame, b: MotionFrame): boolean {
  return (
    a.offsetX === b.offsetX && a.offsetY === b.offsetY && a.scale === b.scale
  );
}

function sameMotion(a: SlotMotion, b: SlotMotion): boolean {
  return sameFrame(a.start, b.start) && sameFrame(a.end, b.end);
}
