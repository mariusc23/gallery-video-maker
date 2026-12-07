import { describe, expect, it } from "vitest";

import { makePhoto, makeSlide, makeVideo } from "@/test/fixtures";

import {
  clipFrameCount,
  clipRange,
  clipSecondsAt,
  clipSlideDuration,
  formatClipTime,
  isVideo,
  normalizeSlides,
  trimPointOffset,
} from "./clipTiming";

const crop = { objectFit: "cover" as const, offsetX: 0, offsetY: 0 };

describe("clipRange", () => {
  it("covers the whole clip when there is no trim", () => {
    expect(clipRange(makeVideo("v", 4), crop)).toEqual({ end: 120, start: 0 });
  });

  it("uses the trim", () => {
    expect(
      clipRange(makeVideo("v", 4), { ...crop, trimEnd: 90, trimStart: 30 })
    ).toEqual({ end: 90, start: 30 });
  });

  it("keeps a trim that no longer fits inside the clip", () => {
    expect(
      clipRange(makeVideo("v", 2), { ...crop, trimEnd: 500, trimStart: 400 })
    ).toEqual({ end: 60, start: 59 });
  });

  it("always plays at least one frame", () => {
    expect(
      clipRange(makeVideo("v", 4), { ...crop, trimEnd: 10, trimStart: 10 })
    ).toEqual({ end: 11, start: 10 });
    expect(clipFrameCount(makeVideo("v", 0))).toBe(1);
  });
});

describe("clipSecondsAt", () => {
  const range = { end: 90, start: 30 };

  it("starts at the trim start", () => {
    expect(clipSecondsAt(range, 0, 30)).toBe(1);
  });

  it("advances one frame at a time at any frame rate", () => {
    expect(clipSecondsAt(range, 30, 30)).toBeCloseTo(2);
    expect(clipSecondsAt(range, 30, 60)).toBeCloseTo(1.5);
  });

  it("holds the last frame of the trim", () => {
    expect(clipSecondsAt(range, 59, 30)).toBeCloseTo(3 - 1 / 30);
    expect(clipSecondsAt(range, 500, 30)).toBeCloseTo(3 - 1 / 30);
    expect(clipSecondsAt(range, 500, 60)).toBeCloseTo(3 - 1 / 60);
  });
});

describe("clip slides", () => {
  const photos = {
    p: makePhoto("p"),
    v: makeVideo("v", 4),
  };

  it("sets a single-clip slide's length from the trim", () => {
    const slide = makeSlide("s", ["v"]);
    slide.slotCrops = [{ ...crop, trimEnd: 100, trimStart: 40 }];
    expect(clipSlideDuration(slide, photos)).toBe(60);
  });

  it("leaves photo slides and collages alone", () => {
    expect(clipSlideDuration(makeSlide("s", ["p"]), photos)).toBeNull();
    expect(
      clipSlideDuration(makeSlide("s", ["v", "p"], "split-horizontal"), photos)
    ).toBeNull();
    expect(clipSlideDuration(makeSlide("s", [""]), photos)).toBeNull();
  });

  it("returns the same array when every duration is already right", () => {
    const slides = [
      makeSlide("a", ["p"]),
      { ...makeSlide("b", ["v"]), duration: 120 },
    ];
    expect(normalizeSlides(slides, photos)).toBe(slides);
  });

  it("replaces only the slides whose length changed", () => {
    const photoSlide = makeSlide("a", ["p"]);
    const slides = [photoSlide, makeSlide("b", ["v"])];
    const normalized = normalizeSlides(slides, photos);
    expect(normalized).not.toBe(slides);
    expect(normalized[0]).toBe(photoSlide);
    expect(normalized[1].duration).toBe(120);
  });

  it("recognises videos", () => {
    expect(isVideo(photos.v)).toBe(true);
    expect(isVideo(photos.p)).toBe(false);
    expect(isVideo(undefined)).toBe(false);
  });
});

describe("formatClipTime", () => {
  it("shows minutes, seconds and tenths", () => {
    expect(formatClipTime(0)).toBe("0:00.0");
    expect(formatClipTime(45)).toBe("0:01.5");
    expect(formatClipTime(1799)).toBe("1:00.0");
    expect(formatClipTime(1830)).toBe("1:01.0");
  });
});

describe("trimPointOffset", () => {
  const video = makeVideo("v", 4);

  it("shows the trim start on the first frame of the slide", () => {
    const slide = makeSlide("s", ["v"]);
    slide.slotCrops = [{ ...crop, trimEnd: 100, trimStart: 40 }];
    expect(trimPointOffset(slide, 0, video, "start")).toBe(0);
  });

  it("shows the trim end on the last frame of the clip", () => {
    const slide = { ...makeSlide("s", ["v"]), duration: 60 };
    slide.slotCrops = [{ ...crop, trimEnd: 100, trimStart: 40 }];
    expect(trimPointOffset(slide, 0, video, "end")).toBe(59);
  });

  it("stops at the last frame of a slide that is shorter than the clip", () => {
    const slide = { ...makeSlide("s", ["p", "v"], "split-horizontal") };
    slide.duration = 30;
    slide.slotCrops = [crop, { ...crop, trimEnd: 100, trimStart: 40 }];
    expect(trimPointOffset(slide, 1, video, "end")).toBe(29);
  });
});
