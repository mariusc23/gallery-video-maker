import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeAudioTrack } from "@/test/fixtures";

import { auditionRange, startAudition } from "./audition";

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  currentTime = 0;
  isPlaying = false;

  constructor() {
    super();
    FakeAudio.all.push(this);
  }

  load() {
    this.dispatchEvent(new Event("loadedmetadata"));
  }

  pause() {
    this.isPlaying = false;
  }

  play() {
    this.isPlaying = true;
    return Promise.resolve();
  }
}

let frames: FrameRequestCallback[] = [];
const runFrame = () => {
  const due = frames;
  frames = [];
  for (const callback of due) callback(0);
};

beforeEach(() => {
  FakeAudio.all = [];
  frames = [];
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("auditionRange", () => {
  it("covers only the trimmed part of the song", () => {
    expect(
      auditionRange(makeAudioTrack("a", 60, { trimEnd: 40, trimStart: 12 }))
    ).toEqual({ end: 40, start: 12 });
  });

  it("plays to the end of the song when the end is not trimmed", () => {
    expect(auditionRange(makeAudioTrack("a", 60, { trimStart: 5 }))).toEqual({
      end: 60,
      start: 5,
    });
  });
});

describe("startAudition", () => {
  it("starts at the trim start and stops at the trim end", async () => {
    const onStop = vi.fn();
    startAudition("blob:a", { end: 20, start: 10 }, onStop);
    const [audio] = FakeAudio.all;
    audio.load();
    expect(audio.currentTime).toBe(10);
    await Promise.resolve();
    expect(audio.isPlaying).toBe(true);

    audio.currentTime = 19.9;
    runFrame();
    expect(onStop).not.toHaveBeenCalled();

    audio.currentTime = 20;
    runFrame();
    expect(audio.isPlaying).toBe(false);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("stops the audition that plays when another starts", async () => {
    const onFirstStop = vi.fn();
    startAudition("blob:a", { end: 20, start: 0 }, onFirstStop);
    FakeAudio.all[0].load();
    await Promise.resolve();

    startAudition("blob:b", { end: 20, start: 0 }, vi.fn());
    expect(FakeAudio.all[0].isPlaying).toBe(false);
    expect(onFirstStop).toHaveBeenCalledTimes(1);
  });

  it("does not play when stopped before the song loads", async () => {
    const stop = startAudition("blob:a", { end: 20, start: 0 }, vi.fn());
    stop();
    FakeAudio.all[0].load();
    await Promise.resolve();
    expect(FakeAudio.all[0].isPlaying).toBe(false);
  });
});
