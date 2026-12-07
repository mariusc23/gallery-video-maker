import type { AudioTrack } from "@/types";

export const MIN_TRACK_SECONDS = 1;

export type TrackDragMode = "move" | "trimEnd" | "trimStart";

type TrackPlacement = Pick<
  AudioTrack,
  "duration" | "startTime" | "trimEnd" | "trimStart"
>;

export function draggedTrack(
  track: TrackPlacement,
  mode: TrackDragMode,
  seconds: number
): Partial<Pick<AudioTrack, "startTime" | "trimEnd" | "trimStart">> {
  const end = track.trimEnd ?? track.duration;
  const minLength = Math.min(MIN_TRACK_SECONDS, track.duration);

  if (mode === "move") {
    return { startTime: Math.max(0, track.startTime + seconds) };
  }

  if (mode === "trimStart") {
    // The song stays where it is on the timeline, so the block start moves
    // with the trim. It cannot move before the start of the video.
    const shift = clamp(
      seconds,
      -Math.min(track.trimStart, track.startTime),
      Math.max(0, end - minLength - track.trimStart)
    );
    return {
      startTime: track.startTime + shift,
      trimStart: track.trimStart + shift,
    };
  }

  const trimEnd = clamp(
    end + seconds,
    Math.min(end, track.trimStart + minLength),
    track.duration
  );
  return { trimEnd: trimEnd >= track.duration ? undefined : trimEnd };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
