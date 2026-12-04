import { describe, expect, it } from "vitest";

import {
  finalCutExtension,
  planFinalCutAudio,
  planFinalCutClip,
} from "./finalCutMedia";

describe("Final Cut clip compatibility", () => {
  it("keeps containers Final Cut reads and renames the rest to MP4", () => {
    expect(finalCutExtension(".mov")).toBe(".mov");
    expect(finalCutExtension(".mp4")).toBe(".mp4");
    expect(finalCutExtension(".m4v")).toBe(".m4v");
    expect(finalCutExtension(".webm")).toBe(".mp4");
    expect(finalCutExtension(".mkv")).toBe(".mp4");
  });

  it("copies H.264, HEVC and ProRes clips with AAC, PCM or no sound", () => {
    expect(planFinalCutClip(true, "avc", "aac").convert).toBe(false);
    expect(planFinalCutClip(true, "hevc", "pcm-s16").convert).toBe(false);
    expect(planFinalCutClip(true, "prores", undefined).convert).toBe(false);
  });

  it("converts clips in other containers or with other codecs", () => {
    expect(planFinalCutClip(false, "avc", "aac").convert).toBe(true);
    expect(planFinalCutClip(false, "vp9", undefined).convert).toBe(true);
    expect(planFinalCutClip(true, "av1", "aac").convert).toBe(true);
    expect(planFinalCutClip(true, "avc", "opus").convert).toBe(true);
    expect(planFinalCutClip(true, "avc", null).convert).toBe(true);
    expect(planFinalCutClip(true, null, "aac").convert).toBe(true);
  });
});

describe("Final Cut music compatibility", () => {
  it("copies MP3, AAC, WAV and AIFF music", () => {
    expect(planFinalCutAudio(".mp3", "mp3")).toEqual({
      convert: false,
      extension: ".mp3",
    });
    expect(planFinalCutAudio(".m4a", "aac").convert).toBe(false);
    expect(planFinalCutAudio(".wav", "pcm-s16").convert).toBe(false);
    expect(planFinalCutAudio(".aiff", "pcm-s16be").convert).toBe(false);
  });

  it("converts other music to AAC in an M4A file", () => {
    expect(planFinalCutAudio(".flac", "flac")).toEqual({
      convert: true,
      extension: ".m4a",
    });
    expect(planFinalCutAudio(".ogg", "vorbis").convert).toBe(true);
    expect(planFinalCutAudio(".m4a", "opus").convert).toBe(true);
    expect(planFinalCutAudio(".aac", "aac").convert).toBe(true);
  });
});
