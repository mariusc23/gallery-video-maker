import type { AudioTrack } from "@/types";

import { timelineBeats } from "./beats";

const ATTACK_SECONDS = 0.04;
const DECAY_SECONDS = 0.12;
const DECAY_WINDOW_SECONDS = 6 * DECAY_SECONDS;

// 0 to 1: a quick rise just before each beat and an exponential fall after
// it. The rise starts before the beat, so the peak lands on the beat.
export function beatPulseAmount(seconds: number, beats: number[]): number {
  let amount = 0;
  for (
    let index = firstBeatAfter(beats, seconds - DECAY_WINDOW_SECONDS);
    index < beats.length && beats[index] <= seconds + ATTACK_SECONDS;
    index++
  ) {
    const offset = seconds - beats[index];
    const value =
      offset < 0
        ? 1 + offset / ATTACK_SECONDS
        : Math.exp(-offset / DECAY_SECONDS);
    amount = Math.max(amount, value);
  }
  return amount;
}

export function beatPulseScale(
  seconds: number,
  beats: number[],
  strength: number
): number {
  if (strength <= 0 || beats.length === 0) return 1;
  return 1 + strength * beatPulseAmount(seconds, beats);
}

export function sortedTimelineBeats(tracks: AudioTrack[]): number[] {
  return tracks.flatMap(timelineBeats).sort((a, b) => a - b);
}

function firstBeatAfter(beats: number[], seconds: number): number {
  let low = 0;
  let high = beats.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (beats[middle] < seconds) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}
