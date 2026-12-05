import { describe, expect, it } from "vitest";

import {
  makeAudioTrack,
  makePhoto,
  makeSlide,
  makeVideo,
} from "@/test/fixtures";

import { fitSlidesToBeats, timelineBeats } from "./beats";

const beatsEvery = (seconds: number, count: number) =>
  Array.from({ length: count }, (_, i) => (i + 1) * seconds);

const photos = {
  p1: makePhoto("p1"),
  p2: makePhoto("p2"),
  p3: makePhoto("p3"),
  v1: makeVideo("v1", 4),
};

describe("fitSlidesToBeats", () => {
  it("ends every slide on a beat", () => {
    const slides = ["p1", "p2", "p3"].map((id) => makeSlide(id, [id]));
    const fitted = fitSlidesToBeats(slides, photos, beatsEvery(0.5, 20), 2);
    expect(fitted.map((slide) => slide.duration)).toEqual([30, 30, 30]);
  });

  it("keeps a clip slide length and snaps the next slide to the next beats", () => {
    const clip = { ...makeSlide("clip", ["v1"]), duration: 40 };
    const slides = [makeSlide("a", ["p1"]), clip, makeSlide("b", ["p2"])];
    const fitted = fitSlidesToBeats(slides, photos, beatsEvery(0.5, 20), 2);
    expect(fitted.map((slide) => slide.duration)).toEqual([30, 40, 20]);
  });

  it("skips beats that would make a slide shorter than half a second", () => {
    const slides = [makeSlide("a", ["p1"])];
    const fitted = fitSlidesToBeats(slides, photos, beatsEvery(0.25, 20), 1);
    expect(fitted[0].duration).toBe(15);
  });

  it("continues at the same tempo after the last beat", () => {
    const slides = ["p1", "p2", "p3"].map((id) => makeSlide(id, [id]));
    const fitted = fitSlidesToBeats(slides, photos, beatsEvery(1, 3), 2);
    expect(fitted.map((slide) => slide.duration)).toEqual([60, 60, 60]);
  });

  it("keeps the same tempo before the first beat", () => {
    const slides = ["p1", "p2"].map((id) => makeSlide(id, [id]));
    const beats = beatsEvery(0.5, 20).map((beat) => beat + 20);
    const fitted = fitSlidesToBeats(slides, photos, beats, 4);
    expect(fitted.map((slide) => slide.duration)).toEqual([60, 60]);
  });

  it("leaves slides past the beats alone when the tempo is unknown", () => {
    const slides = ["p1", "p2"].map((id) => makeSlide(id, [id]));
    const fitted = fitSlidesToBeats(slides, photos, [1, 1, 1], 1);
    expect(fitted.map((slide) => slide.duration)).toEqual([30, 90]);
  });

  it("fits only the given slides and keeps the others' length", () => {
    const slides = ["p1", "p2", "p3"].map((id) => makeSlide(id, [id]));
    const fitted = fitSlidesToBeats(
      slides,
      photos,
      beatsEvery(0.5, 40),
      2,
      new Set(["p1", "p3"])
    );
    expect(fitted.map((slide) => slide.duration)).toEqual([30, 90, 30]);
  });

  it("returns the same array when nothing changes", () => {
    const slides = [{ ...makeSlide("a", ["p1"]), duration: 30 }];
    expect(fitSlidesToBeats(slides, photos, beatsEvery(0.5, 4), 2)).toBe(
      slides
    );
  });
});

describe("timelineBeats", () => {
  it("moves beats by the track start and drops beats outside the trim", () => {
    const track = makeAudioTrack("a", 10, {
      beats: [1, 2, 3, 4, 5],
      startTime: 10,
      trimEnd: 4,
      trimStart: 2,
    });
    expect(timelineBeats(track)).toEqual([10, 11, 12]);
  });
});
