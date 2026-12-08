import type { Photo, Slide } from "@/types";

import { BASE_FPS, clipLength, clipRange, isVideo } from "@/utils/clipTiming";

export interface AudioSegment {
  duration: number; // timeline seconds
  photo: Photo;
  sourceStart: number;
  speed: number;
  timelineStart: number;
}

export interface SlideFrames {
  contentFrames: number;
  frames: number;
  startFrame: number;
  transitionFrames: number;
}

export function collectAudioSegments(
  slides: Slide[],
  photos: Record<string, Photo>,
  fps: number
): AudioSegment[] {
  const layout = slideFrameLayout(slides, fps);
  return slides.flatMap((slide, slideIndex) =>
    slide.photoIds.flatMap((photoId, slotIndex): AudioSegment[] => {
      if (slide.blurred) return [];
      const photo = photos[photoId];
      const crop = slide.slotCrops?.[slotIndex];
      if (!isVideo(photo) || !photo.video.hasAudio || crop?.muted) return [];
      const range = clipRange(photo, crop);
      const { frames, startFrame } = layout[slideIndex];
      return [
        {
          duration: Math.min(clipLength(range) / BASE_FPS, frames / fps),
          photo,
          sourceStart: photo.video.startTime + range.start / BASE_FPS,
          speed: range.speed,
          timelineStart: startFrame / fps,
        },
      ];
    })
  );
}

export function slideFrameLayout(slides: Slide[], fps: number): SlideFrames[] {
  const ratio = fps / BASE_FPS;
  const frames = slides.map((slide) => Math.ceil(slide.duration * ratio));
  let startFrame = 0;
  return slides.map((slide, index) => {
    const next = frames[index + 1];
    const transitionFrames =
      next === undefined
        ? 0
        : Math.min(
            Math.ceil(slide.transition.duration * ratio),
            frames[index],
            next
          );
    const entry = {
      contentFrames: frames[index] - transitionFrames,
      frames: frames[index],
      startFrame,
      transitionFrames,
    };
    startFrame += frames[index];
    return entry;
  });
}

export function slideIndexAtFrame(
  layout: SlideFrames[],
  frame: number
): number {
  let low = 0;
  let high = layout.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (layout[middle].startFrame <= frame) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return Math.max(0, low);
}

export function slideRangeInFrames(
  layout: SlideFrames[],
  from: number,
  to: number
): { end: number; start: number } {
  if (layout.length === 0) return { end: 0, start: 0 };
  return {
    end: slideIndexAtFrame(layout, to) + 1,
    start: slideIndexAtFrame(layout, from),
  };
}
