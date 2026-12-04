import { describe, expect, it } from "vitest";

import { makeAudioTrack, makeSlide, makeVideo } from "@/test/fixtures";

import {
  AUTO_FADE_OUT_SECONDS,
  clipSoundRanges,
  DUCK_GAIN,
  DUCK_RAMP_SECONDS,
  fadeOutSeconds,
  musicGainAt,
  musicGainCurve,
  musicSpan,
} from "./musicEnvelope";

const quiet = { duckRanges: [], videoDuration: 100 };

describe("musicSpan", () => {
  it("plays the trimmed part of the file from the start time", () => {
    const track = makeAudioTrack("a", 60, {
      startTime: 5,
      trimEnd: 40,
      trimStart: 10,
    });
    expect(musicSpan(track, 100)).toEqual({
      end: 35,
      sourceStart: 10,
      start: 5,
    });
  });

  it("stops the music at the end of the video", () => {
    expect(musicSpan(makeAudioTrack("a", 60), 20)?.end).toBe(20);
  });

  it("is empty when the track starts after the video ends", () => {
    expect(musicSpan(makeAudioTrack("a", 60, { startTime: 30 }), 20)).toBe(
      null
    );
  });
});

describe("musicGainAt", () => {
  it("is silent outside the track", () => {
    const track = makeAudioTrack("a", 10, { startTime: 2 });
    expect(musicGainAt(track, 1.9, quiet)).toBe(0);
    expect(musicGainAt(track, 12, quiet)).toBe(0);
    expect(musicGainAt(track, 5, quiet)).toBe(1);
  });

  it("scales by the track volume", () => {
    const track = makeAudioTrack("a", 10, { volume: 0.4 });
    expect(musicGainAt(track, 5, quiet)).toBeCloseTo(0.4);
  });

  it("fades in from the start and out to the end", () => {
    const track = makeAudioTrack("a", 10, { fadeIn: 2, fadeOut: 4 });
    expect(musicGainAt(track, 0, quiet)).toBe(0);
    expect(musicGainAt(track, 1, quiet)).toBeCloseTo(0.5);
    expect(musicGainAt(track, 5, quiet)).toBe(1);
    expect(musicGainAt(track, 8, quiet)).toBeCloseTo(0.5);
  });

  it("fades out before the video ends when the music is longer", () => {
    const track = makeAudioTrack("a", 60);
    const context = { duckRanges: [], videoDuration: 20 };
    expect(fadeOutSeconds(track, 20)).toBe(AUTO_FADE_OUT_SECONDS);
    expect(musicGainAt(track, 20 - AUTO_FADE_OUT_SECONDS / 2, context)).toBe(
      0.5
    );
  });

  it("keeps a longer fade-out than the automatic one", () => {
    expect(fadeOutSeconds(makeAudioTrack("a", 60, { fadeOut: 5 }), 20)).toBe(5);
  });

  it("does not fade a track that ends before the video", () => {
    expect(fadeOutSeconds(makeAudioTrack("a", 10), 20)).toBe(0);
  });

  it("ducks under clip sound with a short ramp on each side", () => {
    const track = makeAudioTrack("a", 60);
    const context = {
      duckRanges: [{ end: 14, start: 10 }],
      videoDuration: 60,
    };
    expect(musicGainAt(track, 12, context)).toBeCloseTo(DUCK_GAIN);
    expect(musicGainAt(track, 10 - DUCK_RAMP_SECONDS / 2, context)).toBeCloseTo(
      (1 + DUCK_GAIN) / 2
    );
    expect(musicGainAt(track, 14 + DUCK_RAMP_SECONDS, context)).toBe(1);
    expect(musicGainAt(track, 5, context)).toBe(1);
  });

  it("does not duck a track with ducking turned off", () => {
    const track = makeAudioTrack("a", 60, { duckUnderClips: false });
    const context = { duckRanges: [{ end: 14, start: 10 }], videoDuration: 60 };
    expect(musicGainAt(track, 12, context)).toBe(1);
  });
});

describe("musicGainCurve", () => {
  it("samples the envelope across a window", () => {
    const track = makeAudioTrack("a", 10, { fadeIn: 1 });
    const curve = musicGainCurve(track, 0, 1, quiet, 10);
    expect(curve).toHaveLength(11);
    expect(curve[0]).toBe(0);
    expect(curve[5]).toBeCloseTo(0.5);
  });
});

describe("clipSoundRanges", () => {
  it("lists where unmuted clip sound plays on the timeline", () => {
    const photos = { v: makeVideo("v", 2) };
    const first = { ...makeSlide("a", []), duration: 60 };
    const clip = { ...makeSlide("b", ["v"]), duration: 90 };
    expect(clipSoundRanges([first, clip], photos)).toEqual([
      { end: 4, start: 2 },
    ]);
  });

  it("skips muted clips", () => {
    const photos = { v: makeVideo("v", 2) };
    const clip = makeSlide("b", ["v"]);
    clip.slotCrops![0].muted = true;
    expect(clipSoundRanges([clip], photos)).toEqual([]);
  });
});
