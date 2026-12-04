import { describe, expect, it } from "vitest";

import { computePeaks, PEAKS_PER_SECOND, peaksInRange } from "./waveform";

describe("computePeaks", () => {
  it("takes the loudest sample of each bucket over all channels", () => {
    const left = new Float32Array([0.1, -0.5, 0.2, 0.3]);
    const right = new Float32Array([0.2, 0.1, -0.9, 0.1]);
    expect([...computePeaks([left, right], 2)]).toEqual([
      0.5,
      expect.closeTo(0.9),
    ]);
  });

  it("returns silence for an empty file", () => {
    expect([...computePeaks([], 3)]).toEqual([0, 0, 0]);
  });
});

describe("peaksInRange", () => {
  it("returns the peaks between two times", () => {
    const peaks = new Float32Array(PEAKS_PER_SECOND * 4).map((_, i) => i);
    const range = peaksInRange(peaks, 1, 2);
    expect(range.length).toBe(PEAKS_PER_SECOND);
    expect(range[0]).toBe(PEAKS_PER_SECOND);
  });

  it("returns nothing past the end", () => {
    expect(peaksInRange(new Float32Array(10), 5, 6).length).toBe(0);
  });
});
