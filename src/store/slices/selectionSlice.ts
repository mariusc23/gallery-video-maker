import type { SliceCreator } from "./types";

export interface SelectionSlice {
  clearSelection: () => void;
  currentSlideId: null | string;
  selectAllSlides: () => void;
  selectedSlideIds: Set<string>;
  selectSlide: (slideId: string, multi: boolean) => void;
  selectSlideRange: (slideId: string) => void;
  setCurrentSlide: (slideId: null | string) => void;
  toggleSlideSelection: (slideId: string) => void;
}

export const createSelectionSlice: SliceCreator<SelectionSlice> = (set) => ({
  clearSelection: () =>
    set({ currentSlideId: null, selectedSlideIds: new Set() }),

  currentSlideId: null,

  selectAllSlides: () =>
    set((state) => {
      if (state.slides.length === 0) return state;
      return {
        currentSlideId: state.currentSlideId || state.slides[0].id,
        selectedSlideIds: new Set(state.slides.map((slide) => slide.id)),
      };
    }),

  selectedSlideIds: new Set(),

  selectSlide: (slideId, multi) =>
    set((state) => {
      if (!multi) {
        return {
          currentSlideId: slideId,
          selectedSlideIds: new Set([slideId]),
        };
      }
      return {
        currentSlideId: slideId,
        selectedSlideIds: toggled(state.selectedSlideIds, slideId),
      };
    }),

  selectSlideRange: (slideId) =>
    set((state) => {
      const { currentSlideId, slides } = state;
      if (!currentSlideId) {
        return {
          currentSlideId: slideId,
          selectedSlideIds: new Set([slideId]),
        };
      }
      const from = slides.findIndex((slide) => slide.id === currentSlideId);
      const to = slides.findIndex((slide) => slide.id === slideId);
      if (from === -1 || to === -1) return state;
      const range = slides.slice(Math.min(from, to), Math.max(from, to) + 1);
      return {
        currentSlideId: slideId,
        selectedSlideIds: new Set(range.map((slide) => slide.id)),
      };
    }),

  setCurrentSlide: (slideId) => set({ currentSlideId: slideId }),

  toggleSlideSelection: (slideId) =>
    set((state) => ({
      selectedSlideIds: toggled(state.selectedSlideIds, slideId),
    })),
});

function toggled(ids: Set<string>, id: string): Set<string> {
  const next = new Set(ids);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  return next;
}
