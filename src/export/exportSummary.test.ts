import { describe, expect, it } from "vitest";

import { makeAudioTrack, makePhoto, makeSlide } from "@/test/fixtures";

import {
  defaultExportName,
  exportFileName,
  formatBytes,
  formatDuration,
  projectMediaBytes,
  videoBytesAtMost,
} from "./exportSummary";

describe("export file names", () => {
  it("names the export after the project file", () => {
    expect(defaultExportName("Summer trip.gallery")).toBe("Summer trip");
    expect(defaultExportName(null)).toBe("gallery-video");
  });

  it("adds the extension once", () => {
    expect(exportFileName("Summer trip", "mp4")).toBe("Summer trip.mp4");
    expect(exportFileName("Summer trip.MP4", "mp4")).toBe("Summer trip.MP4");
    expect(exportFileName("Trip", "fcpxmld.zip")).toBe("Trip.fcpxmld.zip");
  });

  it("removes characters that file systems do not accept", () => {
    expect(exportFileName(' a/b:c*?"<>|d. ', "mp4")).toBe("abcd.mp4");
    expect(exportFileName("  ///  ", "mp4")).toBe("gallery-video.mp4");
  });
});

describe("export size", () => {
  it("counts each used file once, and the music", () => {
    const photos = {
      a: { ...makePhoto("a"), file: new File(["12345"], "a.jpg") },
      b: { ...makePhoto("b"), file: new File(["123"], "b.jpg") },
      unused: { ...makePhoto("unused"), file: new File(["1234567"], "u.jpg") },
    };
    const slides = [makeSlide("s1", ["a"]), makeSlide("s2", ["a", "b"])];
    const track = { ...makeAudioTrack("m"), file: new File(["12"], "m.mp3") };
    expect(projectMediaBytes(slides, photos, [track])).toBe(10);
  });

  it("gives the largest video size from the bitrates", () => {
    expect(videoBytesAtMost(8_000_000, 192_000, 10)).toBe(10_240_000);
  });

  it("formats sizes and durations for people", () => {
    expect(formatBytes(900)).toBe("900 B");
    expect(formatBytes(5 * 1024 * 1024 + 300_000)).toBe("5.3 MB");
    expect(formatBytes(42 * 1024 * 1024)).toBe("42 MB");
    expect(formatDuration(65.4)).toBe("1:05");
  });
});
