import { create } from "zustand";

import { normalizeSlides } from "@/utils/clipTiming";

import type { SetGallery } from "./slices/types";

import { connectHistory } from "./history";
import { type ArrangeSlice, createArrangeSlice } from "./slices/arrangeSlice";
import { createMusicSlice, type MusicSlice } from "./slices/musicSlice";
import { createPhotoSlice, type PhotoSlice } from "./slices/photoSlice";
import {
  createPlaybackSlice,
  type PlaybackSlice,
} from "./slices/playbackSlice";
import {
  createSelectionSlice,
  type SelectionSlice,
} from "./slices/selectionSlice";
import {
  createSettingsSlice,
  type SettingsSlice,
} from "./slices/settingsSlice";
import { createSlideSlice, type SlideSlice } from "./slices/slideSlice";

export type { AudioTrackUpdate } from "./slices/musicSlice";

export type GalleryStore = ArrangeSlice &
  MusicSlice &
  PhotoSlice &
  PlaybackSlice &
  SelectionSlice &
  SettingsSlice &
  SlideSlice;

export const useGalleryStore = create<GalleryStore>((setState, get) => {
  // Every write that touches slides or photos goes through normalizeSlides, so
  // that clip slides always match the length of their trimmed clip.
  const set: SetGallery = (update) =>
    setState((state) => {
      const next = typeof update === "function" ? update(state) : update;
      if (next === state || (!next.slides && !next.photos)) return next;
      const slides = next.slides ?? state.slides;
      const normalized = normalizeSlides(slides, next.photos ?? state.photos);
      return normalized === slides ? next : { ...next, slides: normalized };
    });

  return {
    ...createArrangeSlice(set, get),
    ...createMusicSlice(set, get),
    ...createPhotoSlice(set, get),
    ...createPlaybackSlice(set, get),
    ...createSelectionSlice(set, get),
    ...createSettingsSlice(set, get),
    ...createSlideSlice(set, get),
  };
});

connectHistory(useGalleryStore);
