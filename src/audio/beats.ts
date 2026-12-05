import type { AudioTrack, Photo, Slide } from "@/types";

import { BASE_FPS, clipSlideDuration } from "@/utils/clipTiming";

export const MIN_BEAT_SLIDE_FRAMES = 15;

// Moves each slide end onto a beat. Clip slides keep their length because
// their trim sets it, and the slides after them snap to the next beats.
// Slides outside `slideIds` keep their length too.
export function fitSlidesToBeats(
  slides: Slide[],
  photos: Record<string, Photo>,
  beats: number[],
  beatsPerSlide: number,
  slideIds?: ReadonlySet<string>
): Slide[] {
  const sorted = [...beats].sort((a, b) => a - b);
  const interval = medianInterval(sorted);
  const beatAt = (index: number): null | number => {
    if (index >= 0 && index < sorted.length) return sorted[index];
    if (interval === null) return null;
    if (index < 0) return sorted[0] + index * interval;
    return sorted[sorted.length - 1] + (index - sorted.length + 1) * interval;
  };
  const firstIndex = interval === null ? 0 : -Math.floor(sorted[0] / interval);

  let startFrame = 0;
  let changed = false;
  const fitted = slides.map((slide) => {
    if (
      clipSlideDuration(slide, photos) !== null ||
      sorted.length === 0 ||
      (slideIds && !slideIds.has(slide.id))
    ) {
      startFrame += slide.duration;
      return slide;
    }

    let index = firstIndex;
    for (
      let beat = beatAt(index);
      beat !== null && beat * BASE_FPS <= startFrame + 0.5;
      beat = beatAt(index)
    ) {
      index++;
    }
    index += Math.max(1, Math.round(beatsPerSlide)) - 1;

    let end = beatAt(index);
    while (
      end !== null &&
      Math.round(end * BASE_FPS) - startFrame < MIN_BEAT_SLIDE_FRAMES
    ) {
      end = beatAt(++index);
    }
    if (end === null) {
      startFrame += slide.duration;
      return slide;
    }

    const endFrame = Math.round(end * BASE_FPS);
    const duration = endFrame - startFrame;
    startFrame = endFrame;
    if (duration === slide.duration) return slide;
    changed = true;
    return { ...slide, duration };
  });
  return changed ? fitted : slides;
}

// Beats of a track as seconds on the video timeline, inside its trim.
export function timelineBeats(track: AudioTrack): number[] {
  const end = track.trimEnd ?? track.duration;
  return (track.beats ?? [])
    .filter((beat) => beat >= track.trimStart && beat <= end)
    .map((beat) => track.startTime + beat - track.trimStart);
}

function medianInterval(beats: number[]): null | number {
  if (beats.length < 2) return null;
  const gaps = beats
    .slice(1)
    .map((beat, index) => beat - beats[index])
    .sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)];
  return median > 0 ? median : null;
}
