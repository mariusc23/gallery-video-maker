import { describe, expect, it } from "vitest";

import { ANALYSIS_SAMPLE_RATE, detectBeats } from "./beatDetection";

const SAMPLE_RATE = ANALYSIS_SAMPLE_RATE;

function clickTrack(
  bpm: number,
  seconds: number,
  { offBeatLevel = 0, offset = 0.25, seed = 1 } = {}
): { clicks: number[]; samples: Float32Array } {
  const samples = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  let state = seed;
  const noise = () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 1_073_741_824 - 1;
  };
  for (let i = 0; i < samples.length; i++) samples[i] = 0.01 * noise();

  const addClick = (time: number, level: number) => {
    const start = Math.round(time * SAMPLE_RATE);
    for (let i = 0; i < 0.03 * SAMPLE_RATE; i++) {
      const decay = level * Math.exp(-i / (0.005 * SAMPLE_RATE));
      samples[start + i] +=
        decay *
        (0.6 * Math.sin((2 * Math.PI * 1500 * i) / SAMPLE_RATE) +
          0.3 * noise());
    }
  };

  const clicks: number[] = [];
  const interval = 60 / bpm;
  for (let time = offset; time < seconds - interval; time += interval) {
    clicks.push(time);
    addClick(time, 1);
    if (offBeatLevel > 0) addClick(time + interval / 2, offBeatLevel);
  }
  return { clicks, samples };
}

function nearestDistance(value: number, candidates: number[]): number {
  return Math.min(
    ...candidates.map((candidate) => Math.abs(candidate - value))
  );
}

describe("detectBeats", () => {
  it.each([90, 120, 128, 100, 140])(
    "finds the tempo and every click of a %d BPM click track",
    (bpm) => {
      const { clicks, samples } = clickTrack(bpm, 20);
      const result = detectBeats(samples, SAMPLE_RATE);

      expect(result).not.toBeNull();
      expect(Math.abs(result!.bpm - bpm)).toBeLessThanOrEqual(1);
      for (const click of clicks) {
        expect(nearestDistance(click, result!.beats)).toBeLessThan(0.03);
      }
      for (const beat of result!.beats) {
        expect(nearestDistance(beat, clicks)).toBeLessThan(0.03);
      }
    }
  );

  it("follows the beat when quieter off-beats sit between the clicks", () => {
    const { clicks, samples } = clickTrack(110, 20, { offBeatLevel: 0.4 });
    const result = detectBeats(samples, SAMPLE_RATE);

    expect(Math.abs(result!.bpm - 110)).toBeLessThanOrEqual(1);
    for (const beat of result!.beats) {
      expect(nearestDistance(beat, clicks)).toBeLessThan(0.03);
    }
  });

  it("places no beats in the silence before the music starts", () => {
    const { clicks, samples } = clickTrack(120, 16, { offset: 4 });
    const result = detectBeats(samples, SAMPLE_RATE);

    expect(result!.beats[0]).toBeGreaterThan(clicks[0] - 0.03);
  });

  it("finds no tempo in silence", () => {
    expect(
      detectBeats(new Float32Array(SAMPLE_RATE * 5), SAMPLE_RATE)
    ).toBeNull();
  });
});
