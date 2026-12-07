import type { Theme } from "@/data/themes";
import type {
  AudioTrack,
  Photo,
  ProjectSettings,
  Slide,
  SlotCropConfig,
} from "@/types";

import { fitSlidesToBeats, timelineBeats } from "@/audio/beats";
import { frameAspect } from "@/data/layouts";
import { DEFAULT_SLOT_CROP } from "@/types";

import { clipSlideDuration, isVideo } from "./clipTiming";
import { slideSlotAspect, slideSlotShare } from "./motionEditing";
import { createSlotMotion } from "./motionPresets";

export interface ThemeInput {
  audioTracks: AudioTrack[];
  photos: Record<string, Photo>;
  settings: ProjectSettings;
  slides: Slide[];
}

export interface ThemeOutput {
  settings: ProjectSettings;
  slides: Slide[];
}

export function applyTheme(
  input: ThemeInput,
  theme: Theme,
  slideIds?: Iterable<string>
): ThemeOutput {
  const { audioTracks, photos, settings } = input;
  const aspect = frameAspect(settings.aspectRatio);
  const targets = slideIds
    ? new Set(slideIds)
    : new Set(input.slides.map((slide) => slide.id));

  let slideIndex = 0;
  let variant = 0;
  let slides = input.slides.map((slide) => {
    if (!targets.has(slide.id)) return slide;
    const type =
      theme.transitionTypes[slideIndex++ % theme.transitionTypes.length];
    const slideVariant =
      !slide.blurred &&
      slide.photoIds.some(
        (photoId) => photos[photoId] && !isVideo(photos[photoId])
      )
        ? variant++
        : variant;
    const slotCrops = slide.photoIds.map((photoId, slot): SlotCropConfig => {
      const crop = slide.slotCrops?.[slot] ?? { ...DEFAULT_SLOT_CROP };
      const photo = photos[photoId];
      if (!photo || isVideo(photo) || slide.blurred) return crop;
      const { motion: _previous, ...rest } = crop;
      const motion = createSlotMotion(
        theme.motion,
        rest,
        photo,
        slideVariant,
        slideSlotAspect(slide, slot, aspect, settings),
        slideSlotShare(slide, slot)
      );
      return motion ? { ...rest, motion } : rest;
    });
    return {
      ...slide,
      duration: clipSlideDuration(slide, photos) ?? theme.slideDuration,
      slotCrops,
      transition: { duration: theme.transitionDuration, type },
    };
  });

  const beats = audioTracks.flatMap(timelineBeats);
  if (theme.beatsPerSlide && beats.length > 0) {
    slides = fitSlidesToBeats(
      slides,
      photos,
      beats,
      theme.beatsPerSlide,
      targets
    );
  }

  return {
    settings: {
      ...settings,
      backgroundColor: theme.backgroundColor,
      beatPulse: theme.beatPulse ?? 0,
      captionStyle: {
        ...settings.captionStyle,
        background: false,
        ...theme.captionStyle,
      },
      themeId: theme.id,
    },
    slides,
  };
}
