import type { AudioTrack, Photo, SlotCropConfig } from "@/types";

import {
  BASE_FPS,
  clipFrameCount,
  clipRange,
  MIN_TRIM_FRAMES,
} from "@/utils/clipTiming";

export const MIN_PIXELS_PER_SECOND = 2;
export const MAX_PIXELS_PER_SECOND = 400;
export const MIN_SLIDE_FRAMES = 15;
export const GRID_SECONDS = 0.5;

const LABEL_STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
const MIN_LABEL_SPACING = 64;

export interface RulerTicks {
  labelStep: number;
  tickStep: number;
}

export function audioTrackSpan(track: AudioTrack): {
  end: number;
  start: number;
} {
  const length = Math.max(
    0,
    (track.trimEnd ?? track.duration) - track.trimStart
  );
  return { end: track.startTime + length, start: track.startTime };
}

export function clampZoom(pixelsPerSecond: number): number {
  return Math.min(
    MAX_PIXELS_PER_SECOND,
    Math.max(MIN_PIXELS_PER_SECOND, pixelsPerSecond)
  );
}

export function clipTrimEndForDuration(
  photo: Photo,
  crop: SlotCropConfig | undefined,
  duration: number
): number {
  const { speed, start } = clipRange(photo, crop);
  const total = clipFrameCount(photo);
  const end = start + Math.round(duration * speed);
  return Math.min(total, Math.max(start + MIN_TRIM_FRAMES, end));
}

export function fitZoom(totalSeconds: number, viewportWidth: number): number {
  if (totalSeconds <= 0 || viewportWidth <= 0) return 40;
  return clampZoom(viewportWidth / totalSeconds);
}

// Pages the view forward when the playhead leaves it, like most video
// editors, so the view does not move on every frame.
export function followPlayhead(
  playheadX: number,
  scrollLeft: number,
  viewportWidth: number,
  margin = 32
): number {
  if (
    playheadX >= scrollLeft &&
    playheadX <= scrollLeft + viewportWidth - margin
  ) {
    return scrollLeft;
  }
  return Math.max(0, playheadX - margin);
}

export function formatRulerTime(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const rest = (tenths - minutes * 600) / 10;
  const whole = Math.floor(rest);
  const fraction = rest - whole;
  const secondsText = String(whole).padStart(2, "0");
  return fraction > 0
    ? `${minutes}:${secondsText}.${Math.round(fraction * 10)}`
    : `${minutes}:${secondsText}`;
}

export function frameToX(frame: number, pixelsPerSecond: number): number {
  return (frame / BASE_FPS) * pixelsPerSecond;
}

export function resizedDuration(
  startFrame: number,
  endFrame: number,
  minFrames = MIN_SLIDE_FRAMES
): number {
  return Math.max(minFrames, Math.round(endFrame - startFrame));
}

export function rulerTicks(pixelsPerSecond: number): RulerTicks {
  const labelStep =
    LABEL_STEPS.find((step) => step * pixelsPerSecond >= MIN_LABEL_SPACING) ??
    LABEL_STEPS[LABEL_STEPS.length - 1];
  const fifth = labelStep / 5;
  const tickStep = fifth * pixelsPerSecond >= 8 ? fifth : labelStep / 2;
  return { labelStep, tickStep };
}

// Snaps to the nearest beat when one is close enough. Away from the music,
// for example past its end, the grid still gives round lengths.
export function snapSeconds(
  seconds: number,
  beats: readonly number[],
  tolerance: number,
  grid = GRID_SECONDS
): number {
  let nearest: null | number = null;
  for (const beat of beats) {
    if (
      nearest === null ||
      Math.abs(beat - seconds) < Math.abs(nearest - seconds)
    ) {
      nearest = beat;
    }
  }
  if (nearest !== null && Math.abs(nearest - seconds) <= tolerance) {
    return nearest;
  }
  return Math.round(seconds / grid) * grid;
}

export function xToFrame(x: number, pixelsPerSecond: number): number {
  return (x / pixelsPerSecond) * BASE_FPS;
}

export function zoomScrollLeft(
  anchorX: number,
  scrollLeft: number,
  from: number,
  to: number
): number {
  const seconds = (scrollLeft + anchorX) / from;
  return Math.max(0, seconds * to - anchorX);
}
