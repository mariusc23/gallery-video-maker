import { NoReactInternals } from "remotion/no-react";
import { describe, expect, it } from "vitest";

import { makePhoto, makeSlide, makeVideo } from "@/test/fixtures";

import {
  clipFrameCount,
  clipLength,
  clipPlayFrames,
  clipRange,
  clipSecondsAt,
  clipSlideDuration,
  clipSpeed,
  formatClipTime,
  isVideo,
  normalizeClipSpeeds,
  normalizeSlides,
  trimPointOffset,
} from "./clipTiming";

const crop = { objectFit: "cover" as const, offsetX: 0, offsetY: 0 };

describe("clipRange", () => {
  it("covers the whole clip when there is no trim", () => {
    expect(clipRange(makeVideo("v", 4), crop)).toEqual({
      end: 120,
      speed: 1,
      start: 0,
    });
  });

  it("uses the trim", () => {
    expect(
      clipRange(makeVideo("v", 4), { ...crop, trimEnd: 90, trimStart: 30 })
    ).toEqual({ end: 90, speed: 1, start: 30 });
  });

  it("keeps a trim that no longer fits inside the clip", () => {
    expect(
      clipRange(makeVideo("v", 2), { ...crop, trimEnd: 500, trimStart: 400 })
    ).toEqual({ end: 60, speed: 1, start: 59 });
  });

  it("always plays at least one frame", () => {
    expect(
      clipRange(makeVideo("v", 4), { ...crop, trimEnd: 10, trimStart: 10 })
    ).toEqual({ end: 11, speed: 1, start: 10 });
    expect(clipFrameCount(makeVideo("v", 0))).toBe(1);
  });
});

describe("clipSpeed", () => {
  it("is 1 when there is no valid speed", () => {
    expect(clipSpeed(undefined)).toBe(1);
    expect(clipSpeed(Number.NaN)).toBe(1);
    expect(clipSpeed(Infinity)).toBe(1);
    expect(clipSpeed(0)).toBe(1);
    expect(clipSpeed(-2)).toBe(1);
    expect(clipSpeed("2")).toBe(1);
  });

  it("keeps a preset", () => {
    expect(clipSpeed(0.25)).toBe(0.25);
    expect(clipSpeed(4)).toBe(4);
  });

  it("moves other speeds to the nearest preset", () => {
    expect(clipSpeed(0.01)).toBe(0.25);
    expect(clipSpeed(1.3)).toBe(1);
    expect(clipSpeed(1.5)).toBe(2);
    expect(clipSpeed(100)).toBe(4);
  });
});

describe("clipLength", () => {
  it("divides the trimmed source by the speed", () => {
    expect(clipLength({ end: 90, speed: 1, start: 30 })).toBe(60);
    expect(clipLength({ end: 90, speed: 2, start: 30 })).toBe(30);
    expect(clipLength({ end: 90, speed: 0.25, start: 30 })).toBe(240);
  });

  it("does not play past the end of the trim", () => {
    expect(clipLength({ end: 91, speed: 4, start: 30 })).toBe(15);
    expect(clipLength({ end: 31, speed: 4, start: 30 })).toBe(1);
  });

  it("gives the frames at the export frame rate", () => {
    expect(clipPlayFrames({ end: 90, speed: 2, start: 30 }, 60)).toBe(60);
  });
});

describe("clipSecondsAt", () => {
  const range = { end: 90, speed: 1, start: 30 };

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

  it("moves through the source at the clip's speed", () => {
    const fast = { ...range, speed: 2 };
    expect(clipSecondsAt(fast, 0, 30)).toBe(1);
    expect(clipSecondsAt(fast, 15, 30)).toBeCloseTo(2);
    expect(clipSecondsAt(fast, 29, 30)).toBeCloseTo(3 - 2 / 30);
    expect(clipSecondsAt(fast, 500, 30)).toBeCloseTo(3 - 2 / 30);
    const slow = { ...range, speed: 0.25 };
    expect(clipSecondsAt(slow, 120, 30)).toBeCloseTo(2);
    expect(clipSecondsAt(slow, 500, 30)).toBeCloseTo(3 - 0.25 / 30);
  });

  it("matches the time the preview gives the video at every frame", () => {
    for (const speed of [0.25, 0.5, 1, 2, 4]) {
      const clip = { end: 97, speed, start: 30 };
      const length = clipLength(clip);
      for (let frame = 0; frame < length + 10; frame++) {
        const shown = Math.min(frame, length - 1);
        const preview =
          NoReactInternals.getExpectedMediaFrameUncorrected({
            frame: clip.start + shown,
            playbackRate: speed,
            startFrom: clip.start,
          }) / 30;
        expect(clipSecondsAt(clip, frame, 30)).toBeCloseTo(preview, 9);
      }
    }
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

  it("sets a single-clip slide's length from the speed", () => {
    const slide = makeSlide("s", ["v"]);
    slide.slotCrops = [{ ...crop, speed: 2, trimEnd: 100, trimStart: 40 }];
    expect(clipSlideDuration(slide, photos)).toBe(30);
    slide.slotCrops = [{ ...crop, speed: 0.5 }];
    expect(clipSlideDuration(slide, photos)).toBe(240);
  });

  it("recognises videos", () => {
    expect(isVideo(photos.v)).toBe(true);
    expect(isVideo(photos.p)).toBe(false);
    expect(isVideo(undefined)).toBe(false);
  });
});

describe("normalizeClipSpeeds", () => {
  it("returns the same array when every speed is valid", () => {
    const slide = makeSlide("a", ["v"]);
    slide.slotCrops = [{ ...crop, speed: 2 }];
    const slides = [slide, makeSlide("b", ["p"])];
    expect(normalizeClipSpeeds(slides)).toBe(slides);
  });

  it("removes a speed of 1 and speeds that are not numbers", () => {
    const slide = makeSlide("a", ["v", "v"], "split-horizontal");
    slide.slotCrops = [
      { ...crop, speed: 1 },
      { ...crop, speed: Number.NaN },
    ];
    const [normalized] = normalizeClipSpeeds([slide]);
    expect(normalized.slotCrops?.map((c) => c.speed)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("moves other speeds to the nearest preset", () => {
    const slide = makeSlide("a", ["v"]);
    slide.slotCrops = [{ ...crop, speed: 50 }];
    expect(normalizeClipSpeeds([slide])[0].slotCrops?.[0].speed).toBe(4);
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

  it("shows the trim end where the clip ends at its speed", () => {
    const slide = { ...makeSlide("s", ["v"]), duration: 30 };
    slide.slotCrops = [{ ...crop, speed: 2, trimEnd: 100, trimStart: 40 }];
    expect(trimPointOffset(slide, 0, video, "end")).toBe(29);
  });
});
