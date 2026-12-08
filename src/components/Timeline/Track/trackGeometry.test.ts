import { describe, expect, it } from "vitest";

import { makeAudioTrack, makeVideo } from "@/test/fixtures";

import {
  audioTrackSpan,
  clampZoom,
  clipTrimEndForDuration,
  fitZoom,
  followPlayhead,
  formatRulerTime,
  frameToX,
  MAX_PIXELS_PER_SECOND,
  MIN_PIXELS_PER_SECOND,
  resizedDuration,
  rulerTicks,
  snapSeconds,
  xToFrame,
  zoomScrollLeft,
} from "./trackGeometry";

const crop = { objectFit: "cover" as const, offsetX: 0, offsetY: 0 };

describe("frameToX and xToFrame", () => {
  it("convert frames at 30 fps to pixels and back", () => {
    expect(frameToX(90, 40)).toBe(120);
    expect(xToFrame(120, 40)).toBe(90);
  });
});

describe("snapSeconds", () => {
  it("snaps to the half-second grid when there are no beats", () => {
    expect(snapSeconds(2.2, [], 1)).toBe(2);
    expect(snapSeconds(2.3, [], 1)).toBe(2.5);
  });

  it("snaps to the nearest beat", () => {
    expect(snapSeconds(2.2, [1.1, 1.9, 2.7], 1)).toBe(1.9);
    expect(snapSeconds(2.5, [1.1, 1.9, 2.7], 1)).toBe(2.7);
  });

  it("falls back to the grid when no beat is close enough", () => {
    expect(snapSeconds(10.2, [1, 2, 3], 1)).toBe(10);
  });
});

describe("resizedDuration", () => {
  it("measures from the slide start", () => {
    expect(resizedDuration(30, 120)).toBe(90);
  });

  it("never goes below half a second", () => {
    expect(resizedDuration(30, 20)).toBe(15);
  });
});

describe("clipTrimEndForDuration", () => {
  const video = makeVideo("v", 4);

  it("moves the trim end to give the slide the requested length", () => {
    expect(clipTrimEndForDuration(video, { ...crop, trimStart: 30 }, 45)).toBe(
      75
    );
  });

  it("uses source frames at the clip's speed", () => {
    expect(
      clipTrimEndForDuration(video, { ...crop, speed: 2, trimStart: 30 }, 30)
    ).toBe(90);
    expect(
      clipTrimEndForDuration(video, { ...crop, speed: 0.5, trimStart: 30 }, 60)
    ).toBe(60);
  });

  it("stops at the end of the clip", () => {
    expect(clipTrimEndForDuration(video, crop, 500)).toBe(120);
  });

  it("keeps the shortest allowed trim", () => {
    expect(clipTrimEndForDuration(video, { ...crop, trimStart: 30 }, 1)).toBe(
      45
    );
  });
});

describe("rulerTicks", () => {
  it("spaces labels at least 64 pixels apart", () => {
    expect(rulerTicks(40).labelStep).toBe(2);
    expect(rulerTicks(200).labelStep).toBe(0.5);
    expect(rulerTicks(3).labelStep).toBe(30);
  });

  it("puts minor ticks between labels", () => {
    expect(rulerTicks(40)).toEqual({ labelStep: 2, tickStep: 0.4 });
  });
});

describe("formatRulerTime", () => {
  it("shows minutes, seconds and tenths when needed", () => {
    expect(formatRulerTime(0)).toBe("0:00");
    expect(formatRulerTime(5)).toBe("0:05");
    expect(formatRulerTime(2.5)).toBe("0:02.5");
    expect(formatRulerTime(90)).toBe("1:30");
  });
});

describe("zoom", () => {
  it("keeps the zoom inside the limits", () => {
    expect(clampZoom(0.1)).toBe(MIN_PIXELS_PER_SECOND);
    expect(clampZoom(10_000)).toBe(MAX_PIXELS_PER_SECOND);
  });

  it("fits the whole video in the view", () => {
    expect(fitZoom(30, 600)).toBe(20);
  });

  it("keeps the time under the pointer in place", () => {
    const scrollLeft = zoomScrollLeft(100, 200, 40, 80);
    expect((scrollLeft + 100) / 80).toBe((200 + 100) / 40);
  });

  it("does not scroll before the start", () => {
    expect(zoomScrollLeft(100, 0, 80, 40)).toBe(0);
  });
});

describe("followPlayhead", () => {
  it("keeps the scroll while the playhead is in view", () => {
    expect(followPlayhead(300, 100, 500)).toBe(100);
  });

  it("pages forward when the playhead reaches the right edge", () => {
    expect(followPlayhead(590, 100, 500)).toBe(558);
  });

  it("jumps back when the playhead is before the view", () => {
    expect(followPlayhead(10, 100, 500)).toBe(0);
  });
});

describe("audioTrackSpan", () => {
  it("places the trimmed part of the track at its start time", () => {
    const track = makeAudioTrack("a", 60, {
      startTime: 5,
      trimEnd: 40,
      trimStart: 10,
    });
    expect(audioTrackSpan(track)).toEqual({ end: 35, start: 5 });
  });
});
