import type { Slide, SlideCaption, SlotCropConfig } from "@/types";

import {
  fillEmptySlots,
  moveSlidesTo,
  slideAtFrame,
  totalFrames,
  withSlotCrop,
} from "@/utils/slideEdits";
import { makeTitleSlide } from "@/utils/titleSlides";

import type { SliceCreator } from "./types";

import { recordChange } from "../history";

export interface SlideSlice {
  addPhotosToSelectedSlides: (photoIds: string[]) => void;
  batchUpdateSlides: (
    slideIds: string[],
    updates: Partial<Omit<Slide, "id" | "layoutId" | "photoIds">>
  ) => void;
  deleteSlides: (slideIds: string[]) => void;
  getSlideAtFrame: (frame: number) => null | Slide;
  getTotalDuration: () => number;
  insertTitleSlide: (
    afterSlideId: null | string,
    caption?: Partial<SlideCaption>
  ) => string;
  reorderSelectedSlides: (targetIndex: number) => void;
  reorderSlides: (oldIndex: number, newIndex: number) => void;
  slides: Slide[];
  updateCaptions: (slideIds: string[], updates: Partial<SlideCaption>) => void;
  updateSlide: (slideId: string, updates: Partial<Slide>) => void;
  updateSlotCrop: (
    slideId: string,
    slotIndex: number,
    cropUpdates: Partial<SlotCropConfig>
  ) => void;
}

export const createSlideSlice: SliceCreator<SlideSlice> = (set, get) => ({
  addPhotosToSelectedSlides: (photoIds) => {
    const { selectedSlideIds } = get();
    if (selectedSlideIds.size === 0 || photoIds.length === 0) return;
    recordChange("Add photos to slides", () =>
      set((state) => ({
        slides: fillEmptySlots(state.slides, state.selectedSlideIds, photoIds),
      }))
    );
  },

  batchUpdateSlides: (slideIds, updates) =>
    recordChange("Edit slides", () =>
      set((state) => ({
        slides: state.slides.map((slide) =>
          slideIds.includes(slide.id)
            ? ({ ...slide, ...updates } as Slide)
            : slide
        ),
      }))
    ),

  deleteSlides: (slideIds) =>
    recordChange(slideIds.length === 1 ? "Delete slide" : "Delete slides", () =>
      set((state) => {
        const deleted = new Set(slideIds);
        return {
          currentSlideId: deleted.has(state.currentSlideId ?? "")
            ? null
            : state.currentSlideId,
          selectedSlideIds: new Set(
            [...state.selectedSlideIds].filter((id) => !deleted.has(id))
          ),
          slides: state.slides.filter((slide) => !deleted.has(slide.id)),
        };
      })
    ),

  getSlideAtFrame: (frame) => slideAtFrame(get().slides, frame),

  getTotalDuration: () => totalFrames(get().slides),

  insertTitleSlide: (afterSlideId, caption) => {
    const slide = makeTitleSlide(caption);
    recordChange("Add title slide", () =>
      set((state) => {
        const index = state.slides.findIndex((s) => s.id === afterSlideId);
        const slides = [...state.slides];
        slides.splice(index === -1 ? slides.length : index + 1, 0, slide);
        return {
          currentSlideId: slide.id,
          selectedSlideIds: new Set([slide.id]),
          slides,
        };
      })
    );
    return slide.id;
  },

  reorderSelectedSlides: (targetIndex) => {
    if (get().selectedSlideIds.size === 0) return;
    recordChange("Move slides", () =>
      set((state) => ({
        slides: moveSlidesTo(state.slides, state.selectedSlideIds, targetIndex),
      }))
    );
  },

  reorderSlides: (oldIndex, newIndex) => {
    if (oldIndex === newIndex) return;
    recordChange("Move slide", () =>
      set((state) => {
        const slides = [...state.slides];
        const [moved] = slides.splice(oldIndex, 1);
        slides.splice(newIndex, 0, moved);
        return { slides };
      })
    );
  },

  slides: [],

  updateCaptions: (slideIds, updates) =>
    recordChange("Edit captions", () =>
      set((state) => ({
        slides: state.slides.map((slide) =>
          slide.caption && slideIds.includes(slide.id)
            ? { ...slide, caption: { ...slide.caption, ...updates } }
            : slide
        ),
      }))
    ),

  updateSlide: (slideId, updates) =>
    recordChange("Edit slide", () =>
      set((state) => ({
        slides: state.slides.map((slide) =>
          slide.id === slideId ? ({ ...slide, ...updates } as Slide) : slide
        ),
      }))
    ),

  updateSlotCrop: (slideId, slotIndex, cropUpdates) =>
    recordChange("Adjust crop", () =>
      set((state) => ({
        slides: state.slides.map((slide) =>
          slide.id === slideId
            ? withSlotCrop(slide, slotIndex, cropUpdates)
            : slide
        ),
      }))
    ),
});
