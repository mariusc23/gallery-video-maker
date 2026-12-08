import { describe, expect, it } from "vitest";

import { makePhoto, makeSlide, makeVideo } from "@/test/fixtures";

import {
  collectAudioSegments,
  slideFrameLayout,
  slideIndexAtFrame,
  slideRangeInFrames,
} from "./exportTimeline";

describe("slideFrameLayout", () => {
  it("places slides one after another and takes transitions from the tail", () => {
    const slides = [makeSlide("a", ["p"]), makeSlide("b", ["p"])];
    expect(slideFrameLayout(slides, 30)).toEqual([
      { contentFrames: 75, frames: 90, startFrame: 0, transitionFrames: 15 },
      { contentFrames: 90, frames: 90, startFrame: 90, transitionFrames: 0 },
    ]);
  });

  it("scales to the export frame rate", () => {
    const slides = [makeSlide("a", ["p"]), makeSlide("b", ["p"])];
    expect(slideFrameLayout(slides, 60)[0]).toEqual({
      contentFrames: 150,
      frames: 180,
      startFrame: 0,
      transitionFrames: 30,
    });
  });

  it("keeps a transition inside both slides", () => {
    const short = { ...makeSlide("a", ["p"]), duration: 10 };
    const slides = [
      short,
      makeSlide("b", ["p"]),
      { ...makeSlide("c", ["p"]), duration: 5 },
    ];
    const layout = slideFrameLayout(slides, 30);
    expect(layout[0].transitionFrames).toBe(10);
    expect(layout[0].contentFrames).toBe(0);
    expect(layout[1].transitionFrames).toBe(5);
  });
});

describe("collectAudioSegments", () => {
  const photos = {
    p: makePhoto("p"),
    quiet: makeVideo("quiet", 5, { hasAudio: false }),
    v: makeVideo("v", 10, { startTime: 0.5 }),
  };

  it("plays each unmuted clip from its trim for as long as its slide shows it", () => {
    const clip = makeSlide("a", ["v"]);
    clip.slotCrops = [
      {
        objectFit: "cover",
        offsetX: 0,
        offsetY: 0,
        trimEnd: 120,
        trimStart: 60,
      },
    ];
    const collage = makeSlide("b", ["v", "p"], "split-horizontal");
    const segments = collectAudioSegments(
      [makeSlide("photo", ["p"]), { ...clip, duration: 60 }, collage],
      photos,
      30
    );
    expect(
      segments.map(({ duration, sourceStart, timelineStart }) => ({
        duration,
        sourceStart,
        timelineStart,
      }))
    ).toEqual([
      { duration: 2, sourceStart: 2.5, timelineStart: 3 },
      { duration: 3, sourceStart: 0.5, timelineStart: 5 },
    ]);
  });

  it("plays a clip's sound for its length on the timeline at its speed", () => {
    const crop = { objectFit: "cover" as const, offsetX: 0, offsetY: 0 };
    const fast = { ...makeSlide("a", ["v"]), duration: 30 };
    fast.slotCrops = [{ ...crop, speed: 2, trimEnd: 120, trimStart: 60 }];
    const slow = makeSlide("b", ["v", "p"], "split-horizontal");
    slow.slotCrops = [{ ...crop, speed: 0.5, trimEnd: 120, trimStart: 60 }];
    const segments = collectAudioSegments([fast, slow], photos, 30);
    expect(
      segments.map(({ duration, sourceStart, speed, timelineStart }) => ({
        duration,
        sourceStart,
        speed,
        timelineStart,
      }))
    ).toEqual([
      { duration: 1, sourceStart: 2.5, speed: 2, timelineStart: 0 },
      { duration: 3, sourceStart: 2.5, speed: 0.5, timelineStart: 1 },
    ]);
  });

  it("skips muted clips and clips without sound", () => {
    const muted = makeSlide("a", ["v"]);
    muted.slotCrops = [
      { muted: true, objectFit: "cover", offsetX: 0, offsetY: 0 },
    ];
    expect(
      collectAudioSegments([muted, makeSlide("b", ["quiet"])], photos, 30)
    ).toEqual([]);
  });
});

describe("slideIndexAtFrame", () => {
  const slides = [
    { ...makeSlide("a", ["p"]), duration: 30 },
    { ...makeSlide("b", ["p"]), duration: 10 },
    { ...makeSlide("c", ["p"]), duration: 60 },
  ];
  const layout = slideFrameLayout(slides, 30);

  it("finds the slide that shows a frame", () => {
    expect(slideIndexAtFrame(layout, 0)).toBe(0);
    expect(slideIndexAtFrame(layout, 29)).toBe(0);
    expect(slideIndexAtFrame(layout, 30)).toBe(1);
    expect(slideIndexAtFrame(layout, 39)).toBe(1);
    expect(slideIndexAtFrame(layout, 40)).toBe(2);
  });

  it("clamps frames outside the video to the first and last slide", () => {
    expect(slideIndexAtFrame(layout, -5)).toBe(0);
    expect(slideIndexAtFrame(layout, 500)).toBe(2);
  });
});

describe("slideRangeInFrames", () => {
  const slides = ["a", "b", "c", "d"].map((id) => ({
    ...makeSlide(id, ["p"]),
    duration: 30,
  }));
  const layout = slideFrameLayout(slides, 30);

  it("covers every slide that overlaps the frames", () => {
    expect(slideRangeInFrames(layout, 0, 29)).toEqual({ end: 1, start: 0 });
    expect(slideRangeInFrames(layout, 29, 30)).toEqual({ end: 2, start: 0 });
    expect(slideRangeInFrames(layout, 45, 100)).toEqual({ end: 4, start: 1 });
  });

  it("is empty when there are no slides", () => {
    expect(slideRangeInFrames([], 0, 100)).toEqual({ end: 0, start: 0 });
  });
});
