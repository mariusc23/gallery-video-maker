import { describe, expect, it } from "vitest";

import { makeAudioTrack } from "@/test/fixtures";

import {
  beatPulseAmount,
  beatPulseScale,
  sortedTimelineBeats,
} from "./beatPulse";

describe("beatPulseAmount", () => {
  const beats = [1, 2, 3];

  it("peaks on the beat", () => {
    expect(beatPulseAmount(2, beats)).toBe(1);
  });

  it("rises just before the beat and falls after it", () => {
    expect(beatPulseAmount(1.98, beats)).toBeCloseTo(0.5);
    expect(beatPulseAmount(2.12, beats)).toBeCloseTo(Math.exp(-1));
    expect(beatPulseAmount(2.5, beats)).toBeLessThan(0.02);
  });

  it("is zero far from any beat", () => {
    expect(beatPulseAmount(0.5, beats)).toBe(0);
    expect(beatPulseAmount(10, beats)).toBe(0);
  });
});

describe("beatPulseScale", () => {
  it("does not zoom when the pulse is off or there are no beats", () => {
    expect(beatPulseScale(1, [1], 0)).toBe(1);
    expect(beatPulseScale(1, [], 0.05)).toBe(1);
  });

  it("zooms by the strength on the beat", () => {
    expect(beatPulseScale(1, [1], 0.05)).toBeCloseTo(1.05);
  });
});

describe("sortedTimelineBeats", () => {
  it("merges the beats of all tracks on the video timeline", () => {
    const first = makeAudioTrack("a", 10, { beats: [1, 3] });
    const second = makeAudioTrack("b", 10, {
      beats: [0.5, 1],
      startTime: 1,
      trimStart: 0.5,
    });
    expect(sortedTimelineBeats([first, second])).toEqual([1, 1, 1.5, 3]);
  });
});
