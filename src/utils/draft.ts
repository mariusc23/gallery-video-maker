import type { Theme } from "@/data/themes";
import type {
  AspectRatioId,
  AudioTrack,
  Photo,
  ProjectSettings,
  Slide,
} from "@/types";

import type { PlaceLookup } from "./places";

import { applyTheme } from "./applyTheme";
import {
  arrangeByDate,
  DEFAULT_ARRANGE_OPTIONS,
  type TitlePlacement,
} from "./arrangeByDate";
import { isVideo } from "./clipTiming";
import { findDuplicateGroups } from "./duplicates";

export interface DraftChoices {
  aspectRatio: AspectRatioId;
  dropBlurry: boolean;
  dropDuplicates: boolean;
  pace?: DraftPace;
  themeId: string;
  titlePlacement?: TitlePlacement;
  titles: DraftTitles;
}

export interface DraftInput {
  audioTracks: AudioTrack[];
  choices: DraftChoices;
  createId: () => string;
  locale?: string;
  photos: Photo[];
  placeAt?: PlaceLookup;
  settings: ProjectSettings;
  theme: Theme;
  timeZone?: string;
}

export interface DraftPace {
  beatsPerSlide?: number;
  slideDuration: number; // in frames at 30fps
}

export interface DraftPhotos {
  blurry: Photo[];
  duplicates: Photo[];
  kept: Photo[];
}

export interface DraftResult {
  settings: ProjectSettings;
  slides: Slide[];
}

export type DraftTitles = "day" | "dayAndPlace" | "none";

// A photo this much less sharp than the median of the set is out of focus or
// shaken, rather than a soft subject.
const BLURRY_SHARE = 0.2;
// Below this many measured photos, the median says little about the set.
const MIN_PHOTOS_FOR_BLUR = 5;

export function chooseDraftPhotos(
  photos: Photo[],
  choices: Pick<DraftChoices, "dropBlurry" | "dropDuplicates">
): DraftPhotos {
  const duplicates = new Set<string>();
  if (choices.dropDuplicates) {
    for (const group of findDuplicateGroups(photos)) {
      for (const id of group.photoIds) {
        if (id !== group.keepId) duplicates.add(id);
      }
    }
  }

  const blurry = new Set<string>();
  if (choices.dropBlurry) {
    const measured = photos.filter(
      (photo) => !isVideo(photo) && photo.sharpness !== undefined
    );
    if (measured.length >= MIN_PHOTOS_FOR_BLUR) {
      const limit = BLURRY_SHARE * median(measured.map((p) => p.sharpness!));
      for (const photo of measured) {
        if (photo.sharpness! < limit && !duplicates.has(photo.id)) {
          blurry.add(photo.id);
        }
      }
    }
  }

  const kept = photos.filter(
    (photo) => !duplicates.has(photo.id) && !blurry.has(photo.id)
  );
  if (kept.length === 0) return { blurry: [], duplicates: [], kept: photos };
  return {
    blurry: photos.filter((photo) => blurry.has(photo.id)),
    duplicates: photos.filter((photo) => duplicates.has(photo.id)),
    kept,
  };
}

export function pacedTheme(theme: Theme, pace?: DraftPace): Theme {
  if (!pace) return theme;
  return {
    ...theme,
    beatsPerSlide:
      theme.beatsPerSlide && (pace.beatsPerSlide ?? theme.beatsPerSlide),
    slideDuration: pace.slideDuration,
    transitionDuration: Math.min(
      theme.transitionDuration,
      Math.floor(pace.slideDuration / 2)
    ),
  };
}

// The photos go in capture order, grouped into collages, with titles, and
// then take on the theme, which also fits the slides to the music beats.
export function planDraft(input: DraftInput): DraftResult {
  const { choices } = input;
  const { kept } = chooseDraftPhotos(input.photos, choices);
  const settings = { ...input.settings, aspectRatio: choices.aspectRatio };
  const slides = arrangeByDate(
    kept,
    {
      ...DEFAULT_ARRANGE_OPTIONS,
      titlePerDay: choices.titles !== "none",
      titlePerPlace: choices.titles === "dayAndPlace",
      titlePlacement: choices.titlePlacement ?? "slide",
    },
    {
      aspectRatio: choices.aspectRatio,
      createId: input.createId,
      locale: input.locale,
      look: settings,
      placeAt: choices.titles === "dayAndPlace" ? input.placeAt : undefined,
      timeZone: input.timeZone,
    }
  );
  return applyTheme(
    {
      audioTracks: input.audioTracks,
      photos: Object.fromEntries(kept.map((photo) => [photo.id, photo])),
      settings,
      slides,
    },
    pacedTheme(input.theme, choices.pace)
  );
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}
