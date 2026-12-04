import { describe, expect, it } from "vitest";

import { RESOLUTION_CONFIGS, resolutionFor } from "./types";

describe("resolutionFor", () => {
  it("keeps the landscape sizes for 16:9", () => {
    expect(resolutionFor("1080p", "16:9")).toEqual(RESOLUTION_CONFIGS["1080p"]);
  });

  it("swaps width and height for 9:16", () => {
    expect(resolutionFor("1080p", "9:16")).toMatchObject({
      height: 1920,
      width: 1080,
    });
    expect(resolutionFor("4k", "9:16")).toMatchObject({
      height: 3840,
      width: 2160,
    });
  });

  it("uses the short side for both edges of 1:1", () => {
    expect(resolutionFor("720p", "1:1")).toMatchObject({
      height: 720,
      width: 720,
    });
  });

  it("gives even sizes for every aspect", () => {
    for (const resolution of ["720p", "1080p", "4k"] as const) {
      for (const aspect of ["16:9", "9:16", "1:1"] as const) {
        const { height, width } = resolutionFor(resolution, aspect);
        expect(width % 2).toBe(0);
        expect(height % 2).toBe(0);
      }
    }
  });

  it("lowers the bitrate with the pixel count", () => {
    expect(resolutionFor("1080p", "9:16").bitrate).toBe(10_000_000);
    expect(resolutionFor("1080p", "1:1").bitrate).toBe(5_600_000);
  });
});
