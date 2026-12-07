import type {
  CollageLayout,
  Photo,
  Slide,
  SlideCaption,
  SlotCropConfig,
} from "@/types";

import { isTitleSlide } from "@/data/layouts";
import { DEFAULT_SLOT_CROP } from "@/types";

import type { SlotFrame } from "./slotBoxes";

import { getInitialSlotCrop, slotAspectRatio } from "./cropUtils";

export const DEFAULT_SLIDE_DURATION = 90;
export const DEFAULT_TRANSITION = { duration: 15, type: "fade" } as const;

export interface RelayoutResult {
  firstNewSlideId: null | string;
  selectedSlideIds: Set<string>;
  slides: Slide[];
}

// Each copy goes right after its slide.
export function duplicateSlides(
  slides: Slide[],
  slideIds: ReadonlySet<string>,
  createId: () => string
): { copyIds: string[]; slides: Slide[] } {
  const copyIds: string[] = [];
  const result = slides.flatMap((slide) => {
    if (!slideIds.has(slide.id)) return [slide];
    const copy = structuredClone(slide);
    copy.id = createId();
    copyIds.push(copy.id);
    return [slide, copy];
  });
  return { copyIds, slides: result };
}

// Each selected slide gets the photos from the start of `photoIds` in its
// empty slots.
export function fillEmptySlots(
  slides: Slide[],
  slideIds: ReadonlySet<string>,
  photoIds: string[]
): Slide[] {
  return slides.map((slide) => {
    if (!slideIds.has(slide.id)) return slide;
    let next = 0;
    const filled = slide.photoIds.map((photoId) =>
      !photoId && next < photoIds.length ? photoIds[next++] : photoId
    );
    return next === 0 ? slide : { ...slide, photoIds: filled };
  });
}

// The selected slides move together, in their order, so that they start at
// `targetIndex` of the original list.
export function moveSlidesTo(
  slides: Slide[],
  slideIds: ReadonlySet<string>,
  targetIndex: number
): Slide[] {
  const moving = slides.filter((slide) => slideIds.has(slide.id));
  const staying = slides.filter((slide) => !slideIds.has(slide.id));
  const stayingBefore = slides
    .slice(0, Math.max(0, targetIndex))
    .filter((slide) => !slideIds.has(slide.id)).length;
  const result = [...staying];
  result.splice(Math.min(stayingBefore, staying.length), 0, ...moving);
  return result;
}

export function newPhotoSlide(
  id: string,
  layout: CollageLayout,
  photoIds: string[],
  photos: Record<string, Photo>,
  frame: SlotFrame
): Slide {
  return {
    duration: DEFAULT_SLIDE_DURATION,
    id,
    layoutId: layout.id,
    photoIds,
    slotCrops: photoIds.map((photoId, index) => {
      const slot = layout.slots[index];
      return slot
        ? getInitialSlotCrop(
            photos[photoId],
            slotAspectRatio(slot, frame.aspect, frame.look)
          )
        : { ...DEFAULT_SLOT_CROP };
    }),
    transition: { ...DEFAULT_TRANSITION },
  };
}

// The photos of the photo slides among `slideIds` flow, in order, into new
// slides of `layout`, which take the place of the first of them. Title slides
// stay where they are and stay selected.
export function relayoutSlides(
  slides: Slide[],
  slideIds: string[],
  layout: CollageLayout,
  createId: () => string
): null | RelayoutResult {
  if (layout.photoCount === 0) return null;
  const targets = new Set(slideIds);
  const titleSlideIds = slides
    .filter((slide) => targets.has(slide.id) && isTitleSlide(slide))
    .map((slide) => slide.id);
  const selected = slides.filter(
    (slide) => targets.has(slide.id) && !isTitleSlide(slide)
  );
  if (selected.length === 0) return null;

  const photoIds: string[] = [];
  const captionAtPhoto = new Map<number, SlideCaption>();
  for (const slide of selected) {
    const first = photoIds.length;
    photoIds.push(...slide.photoIds.filter(Boolean));
    if (slide.caption && photoIds.length > first) {
      captionAtPhoto.set(first, slide.caption);
    }
  }

  const template = selected[0];
  const newSlides: Slide[] = [];
  for (let start = 0; start < photoIds.length; start += layout.photoCount) {
    let caption: SlideCaption | undefined;
    const slotIds = Array.from({ length: layout.photoCount }, (_, slot) => {
      caption ??= captionAtPhoto.get(start + slot);
      return photoIds[start + slot] ?? "";
    });
    newSlides.push({
      ...(caption ? { caption } : {}),
      duration: template.duration,
      id: createId(),
      layoutId: layout.id,
      photoIds: slotIds,
      transition: template.transition,
    });
  }

  const selectedIds = new Set(selected.map((slide) => slide.id));
  const insertAt = slides.findIndex((slide) => selectedIds.has(slide.id));
  const result = slides.filter((slide) => !selectedIds.has(slide.id));
  result.splice(insertAt, 0, ...newSlides);
  return {
    firstNewSlideId: newSlides[0]?.id ?? null,
    selectedSlideIds: new Set([
      ...newSlides.map((slide) => slide.id),
      ...titleSlideIds,
    ]),
    slides: result,
  };
}

// The slide that takes the place of the current one when slides go away: the
// next one that stays, or else the one before.
export function slideAfterDelete(
  slides: Slide[],
  deleted: ReadonlySet<string>,
  currentSlideId: null | string
): null | string {
  if (currentSlideId === null) return null;
  if (!deleted.has(currentSlideId)) return currentSlideId;
  const index = slides.findIndex((slide) => slide.id === currentSlideId);
  const after = slides.slice(index + 1).find((slide) => !deleted.has(slide.id));
  if (after) return after.id;
  const before = slides
    .slice(0, index)
    .reverse()
    .find((slide) => !deleted.has(slide.id));
  return before?.id ?? null;
}

export function slideAtFrame(slides: Slide[], frame: number): null | Slide {
  let start = 0;
  for (const slide of slides) {
    if (frame >= start && frame < start + slide.duration) return slide;
    start += slide.duration;
  }
  return null;
}

// Chunks the photos into slides of `layout`, with empty slots at the end of
// the last one.
export function slidesFromPhotos(
  photoIds: string[],
  layout: CollageLayout,
  photos: Record<string, Photo>,
  frame: SlotFrame,
  createId: () => string
): Slide[] {
  if (layout.photoCount === 0) return [];
  const slides: Slide[] = [];
  for (let start = 0; start < photoIds.length; start += layout.photoCount) {
    const slotIds = Array.from(
      { length: layout.photoCount },
      (_, slot) => photoIds[start + slot] ?? ""
    );
    slides.push(newPhotoSlide(createId(), layout, slotIds, photos, frame));
  }
  return slides;
}

export function totalFrames(slides: Slide[]): number {
  return slides.reduce((total, slide) => total + slide.duration, 0);
}

export function withSlotCrop(
  slide: Slide,
  slotIndex: number,
  updates: Partial<SlotCropConfig>
): Slide {
  const slotCrops = slide.slotCrops
    ? [...slide.slotCrops]
    : slide.photoIds.map(() => ({ ...DEFAULT_SLOT_CROP }));
  while (slotCrops.length <= slotIndex)
    slotCrops.push({ ...DEFAULT_SLOT_CROP });
  slotCrops[slotIndex] = { ...slotCrops[slotIndex], ...updates };
  return { ...slide, slotCrops };
}
