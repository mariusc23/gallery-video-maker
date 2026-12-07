import type { Slide, SlideCaption, SlotCropConfig } from "@/types";

import { generateId } from "@/utils/photoUtils";
import {
  duplicateSlides,
  fillEmptySlots,
  moveSlidesTo,
  slideAfterDelete,
  slideAtFrame,
  totalFrames,
  withSlotCrop,
} from "@/utils/slideEdits";
import { withMediaInSlot } from "@/utils/slotMedia";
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
  duplicateSlides: (slideIds: string[]) => string[];
  getSlideAtFrame: (frame: number) => null | Slide;
  getTotalDuration: () => number;
  insertTitleSlide: (
    anchorSlideId: null | string,
    caption?: Partial<SlideCaption>,
    place?: "after" | "before"
  ) => string;
  placeMediaInSlot: (
    slideId: string,
    slotIndex: number,
    photoId: string
  ) => void;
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
        const currentSlideId = slideAfterDelete(
          state.slides,
          deleted,
          state.currentSlideId
        );
        const kept = [...state.selectedSlideIds].filter(
          (id) => !deleted.has(id)
        );
        return {
          currentSlideId,
          selectedSlideIds: new Set(
            kept.length > 0 || currentSlideId === null ? kept : [currentSlideId]
          ),
          slides: state.slides.filter((slide) => !deleted.has(slide.id)),
        };
      })
    ),

  duplicateSlides: (slideIds) => {
    let copyIds: string[] = [];
    recordChange(
      slideIds.length === 1 ? "Duplicate slide" : "Duplicate slides",
      () =>
        set((state) => {
          const result = duplicateSlides(
            state.slides,
            new Set(slideIds),
            generateId
          );
          copyIds = result.copyIds;
          return {
            currentSlideId: copyIds[0] ?? state.currentSlideId,
            selectedSlideIds: new Set(copyIds),
            slides: result.slides,
          };
        })
    );
    return copyIds;
  },

  getSlideAtFrame: (frame) => slideAtFrame(get().slides, frame),

  getTotalDuration: () => totalFrames(get().slides),

  insertTitleSlide: (anchorSlideId, caption, place = "after") => {
    const slide = makeTitleSlide(caption);
    recordChange("Add title slide", () =>
      set((state) => {
        const index = state.slides.findIndex((s) => s.id === anchorSlideId);
        const slides = [...state.slides];
        const at =
          index === -1
            ? place === "before"
              ? 0
              : slides.length
            : place === "before"
              ? index
              : index + 1;
        slides.splice(at, 0, slide);
        return {
          currentSlideId: slide.id,
          selectedSlideIds: new Set([slide.id]),
          slides,
        };
      })
    );
    return slide.id;
  },

  placeMediaInSlot: (slideId, slotIndex, photoId) => {
    const { slides } = get();
    const slide = slides.find((s) => s.id === slideId);
    if (!slide) return;
    recordChange(
      slide.photoIds[slotIndex] ? "Replace media" : "Add media",
      () =>
        set((state) => ({
          slides: state.slides.map((s) =>
            s.id === slideId
              ? withMediaInSlot(
                  s,
                  slotIndex,
                  photoId,
                  state.photos,
                  state.settings
                )
              : s
          ),
        }))
    );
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
