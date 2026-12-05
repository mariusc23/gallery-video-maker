import type { AspectRatioId, Slide } from "@/types";
import type { PlaceLookup } from "@/utils/places";

import { fitSlidesToBeats, timelineBeats } from "@/audio/beats";
import { COLLAGE_LAYOUTS, frameAspect } from "@/data/layouts";
import { findTheme } from "@/data/themes";
import { applyTheme } from "@/utils/applyTheme";
import { arrangeByDate, type ArrangeOptions } from "@/utils/arrangeByDate";
import { adaptSlidesToAspect } from "@/utils/aspectAdapt";
import { planAutoLayout } from "@/utils/autoLayout";
import { type DraftChoices, planDraft } from "@/utils/draft";
import { generateId } from "@/utils/photoUtils";
import {
  newPhotoSlide,
  relayoutSlides,
  slidesFromPhotos,
} from "@/utils/slideEdits";

import type { SliceCreator } from "./types";

import { recordChange } from "../history";

export interface ArrangeSlice {
  applyTheme: (themeId: string, slideIds?: string[]) => void;
  arrangePhotosByDate: (
    photoIds: string[],
    options: ArrangeOptions,
    mode: "append" | "replace",
    placeAt?: PlaceLookup
  ) => void;
  batchChangeLayout: (slideIds: string[], newLayoutId: string) => void;
  changeFrame: (aspectRatio: AspectRatioId, adaptSlides: boolean) => void;
  createSlidesAutoLayout: (photoIds: string[]) => void;
  createSlidesFromPhotos: (photoIds: string[], layoutId?: string) => void;
  fitSlidesToBeats: (
    beatsPerSlide: number,
    slideIds?: ReadonlySet<string>
  ) => void;
  makeDraft: (choices: DraftChoices, placeAt?: PlaceLookup) => void;
}

export const createArrangeSlice: SliceCreator<ArrangeSlice> = (set, get) => ({
  applyTheme: (themeId, slideIds) => {
    const theme = findTheme(themeId);
    if (!theme) return;
    recordChange(`Apply ${theme.name} theme`, () =>
      set((state) => applyTheme(state, theme, slideIds))
    );
  },

  arrangePhotosByDate: (photoIds, options, mode, placeAt) => {
    const { photos, settings } = get();
    const newSlides = arrangeByDate(
      photoIds.map((id) => photos[id]).filter((photo) => photo !== undefined),
      options,
      {
        aspectRatio: settings.aspectRatio,
        createId: generateId,
        look: settings,
        placeAt,
      }
    );
    if (newSlides.length === 0) return;
    recordChange("Arrange by date", () =>
      set((state) => ({
        currentSlideId: newSlides[0].id,
        selectedSlideIds: new Set([newSlides[0].id]),
        slides:
          mode === "replace" ? newSlides : [...state.slides, ...newSlides],
      }))
    );
  },

  batchChangeLayout: (slideIds, newLayoutId) => {
    const layout = COLLAGE_LAYOUTS.find((l) => l.id === newLayoutId);
    if (!layout) {
      console.error("Layout not found:", newLayoutId);
      return;
    }
    const result = relayoutSlides(get().slides, slideIds, layout, generateId);
    if (!result) return;
    recordChange("Change layout", () =>
      set({
        currentSlideId: result.firstNewSlideId,
        selectedSlideIds: result.selectedSlideIds,
        slides: result.slides,
      })
    );
  },

  changeFrame: (aspectRatio, adaptSlides) =>
    recordChange("Change frame", () =>
      set((state) => ({
        settings: { ...state.settings, aspectRatio },
        ...(adaptSlides
          ? {
              slides: mergeAdapted(
                state.slides,
                adaptSlidesToAspect(
                  state.slides,
                  state.photos,
                  aspectRatio,
                  state.settings
                )
              ),
            }
          : {}),
      }))
    ),

  createSlidesAutoLayout: (photoIds) => {
    if (photoIds.length === 0) return;
    const { photos, settings } = get();
    const frame = {
      aspect: frameAspect(settings.aspectRatio),
      look: settings,
    };
    const newSlides = planAutoLayout(
      photoIds,
      photos,
      settings.aspectRatio
    ).flatMap(({ layoutId, photoIds: slidePhotoIds }) => {
      const layout = COLLAGE_LAYOUTS.find((l) => l.id === layoutId);
      return layout
        ? [newPhotoSlide(generateId(), layout, slidePhotoIds, photos, frame)]
        : [];
    });
    recordChange(
      newSlides.length === 1 ? "Create slide" : "Create slides",
      () => set((state) => ({ slides: [...state.slides, ...newSlides] }))
    );
  },

  createSlidesFromPhotos: (photoIds, layoutId) => {
    if (photoIds.length === 0) return;
    const id = layoutId || "single";
    const layout = COLLAGE_LAYOUTS.find((l) => l.id === id);
    if (!layout) {
      console.error("Layout not found:", id);
      return;
    }
    const { photos, settings } = get();
    const newSlides = slidesFromPhotos(
      photoIds,
      layout,
      photos,
      { aspect: frameAspect(settings.aspectRatio), look: settings },
      generateId
    );
    if (newSlides.length === 0) return;
    recordChange(
      newSlides.length === 1 ? "Create slide" : "Create slides",
      () => set((state) => ({ slides: [...state.slides, ...newSlides] }))
    );
  },

  fitSlidesToBeats: (beatsPerSlide, slideIds) => {
    const beats = get().audioTracks.flatMap(timelineBeats);
    if (beats.length === 0) return;
    recordChange("Fit slides to beats", () =>
      set((state) => ({
        slides: fitSlidesToBeats(
          state.slides,
          state.photos,
          beats,
          beatsPerSlide,
          slideIds
        ),
      }))
    );
  },

  makeDraft: (choices, placeAt) => {
    const theme = findTheme(choices.themeId);
    if (!theme) return;
    const { audioTracks, photos, settings } = get();
    const draft = planDraft({
      audioTracks,
      choices,
      createId: generateId,
      photos: Object.values(photos),
      placeAt,
      settings,
      theme,
    });
    if (draft.slides.length === 0) return;
    recordChange("Make video", () =>
      set({
        currentSlideId: draft.slides[0].id,
        playheadFrame: 0,
        selectedSlideIds: new Set([draft.slides[0].id]),
        settings: draft.settings,
        slides: draft.slides,
      })
    );
  },
});

function mergeAdapted(slides: Slide[], adapted: Slide[]): Slide[] {
  const byId = new Map(adapted.map((slide) => [slide.id, slide]));
  return slides.map((slide) => {
    const next = byId.get(slide.id);
    return next
      ? { ...slide, layoutId: next.layoutId, slotCrops: next.slotCrops }
      : slide;
  });
}
