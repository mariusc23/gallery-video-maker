import type { AudioTrack, Photo, Slide } from "@/types";

import {
  type AudioSegment,
  collectAudioSegments,
} from "@/export/exportTimeline";
import { BASE_FPS } from "@/utils/clipTiming";

export const AUTO_FADE_OUT_SECONDS = 2;
export const DUCK_GAIN = 0.25;
export const DUCK_RAMP_SECONDS = 0.3;

export interface MusicEnvelopeContext {
  duckRanges: TimeRange[]; // timeline seconds where clip sound plays
  videoDuration: number; // seconds
}

// Where a track plays, in timeline seconds, and where that starts in the file.
export interface MusicSpan {
  end: number;
  sourceStart: number;
  start: number;
}

export interface TimeRange {
  end: number;
  start: number;
}

export function clipSoundRanges(
  slides: Slide[],
  photos: Record<string, Photo>,
  fps = BASE_FPS
): TimeRange[] {
  return segmentRanges(collectAudioSegments(slides, photos, fps));
}

// A track cut short by the end of the video always fades out, so the music
// does not stop abruptly.
export function fadeOutSeconds(
  track: AudioTrack,
  videoDuration: number
): number {
  const span = musicSpan(track, videoDuration);
  if (!span) return 0;
  const isCut = trackTimelineEnd(track) > videoDuration + 1e-6;
  const fade = isCut
    ? Math.max(track.fadeOut, AUTO_FADE_OUT_SECONDS)
    : track.fadeOut;
  return Math.min(Math.max(0, fade), span.end - span.start);
}

export function musicGainAt(
  track: AudioTrack,
  time: number,
  context: MusicEnvelopeContext
): number {
  const span = musicSpan(track, context.videoDuration);
  if (!span || time < span.start || time >= span.end) return 0;

  let gain = Math.min(1, Math.max(0, track.volume));
  const fadeIn = Math.min(track.fadeIn, span.end - span.start);
  if (fadeIn > 0) gain *= Math.min(1, (time - span.start) / fadeIn);
  const fadeOut = fadeOutSeconds(track, context.videoDuration);
  if (fadeOut > 0) gain *= Math.min(1, (span.end - time) / fadeOut);
  if (track.duckUnderClips) gain *= duckFactor(time, context.duckRanges);
  return gain;
}

// Gains sampled every 1 / rate seconds from `from`, for Web Audio value curves.
export function musicGainCurve(
  track: AudioTrack,
  from: number,
  to: number,
  context: MusicEnvelopeContext,
  rate = 100
): Float32Array {
  const count = Math.max(2, Math.ceil((to - from) * rate) + 1);
  const step = (to - from) / (count - 1);
  return Float32Array.from({ length: count }, (_, i) =>
    musicGainAt(track, Math.min(from + i * step, to - 1e-6), context)
  );
}

export function musicSpan(
  track: AudioTrack,
  videoDuration: number
): MusicSpan | null {
  const start = Math.max(0, track.startTime);
  const end = Math.min(trackTimelineEnd(track), videoDuration);
  if (end <= start) return null;
  return {
    end,
    sourceStart: track.trimStart + (start - track.startTime),
    start,
  };
}

export function segmentRanges(segments: AudioSegment[]): TimeRange[] {
  return segments.map((segment) => ({
    end: segment.timelineStart + segment.duration,
    start: segment.timelineStart,
  }));
}

export function trackTimelineEnd(track: AudioTrack): number {
  return track.startTime + (track.trimEnd ?? track.duration) - track.trimStart;
}

function duckFactor(time: number, ranges: TimeRange[]): number {
  let factor = 1;
  for (const range of ranges) {
    const distance =
      time < range.start
        ? range.start - time
        : time > range.end
          ? time - range.end
          : 0;
    if (distance >= DUCK_RAMP_SECONDS) continue;
    factor = Math.min(
      factor,
      DUCK_GAIN + ((1 - DUCK_GAIN) * distance) / DUCK_RAMP_SECONDS
    );
  }
  return factor;
}
