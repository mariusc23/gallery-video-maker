import { describe, expect, it } from "vitest";

import { makePhoto, makeSlide, makeVideo } from "@/test/fixtures";

import { collectAudioSegments, slideFrameLayout } from "./exportTimeline";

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
