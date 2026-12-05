import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeAudioTrack, makePhoto, makeSlide } from "@/test/fixtures";

import { replaceDocument, undo, useHistoryStore } from "./history";
import { useGalleryStore } from "./useGalleryStore";

const gallery = () => useGalleryStore.getState();

vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

beforeEach(() => {
  replaceDocument({
    audioTracks: [makeAudioTrack("a1", 30), makeAudioTrack("a2", 30)],
    photos: { p1: makePhoto("p1"), p2: makePhoto("p2") },
    slides: [makeSlide("s1", ["p1"]), makeSlide("s2", ["p2"])],
  });
});

describe("music tracks", () => {
  it("edits one track and undoes the edit", () => {
    gallery().updateAudioTrack("a2", { volume: 0.5 });
    expect(gallery().audioTracks.map((track) => track.volume)).toEqual([
      1, 0.5,
    ]);
    undo();
    expect(gallery().audioTracks[1].volume).toBe(1);
  });

  it("removes a track and brings it back on undo", () => {
    gallery().removeAudioTrack("a1");
    expect(gallery().audioTracks.map((track) => track.id)).toEqual(["a2"]);
    expect(useHistoryStore.getState().undoLabel).toBe("Remove music");
    undo();
    expect(gallery().audioTracks.map((track) => track.id)).toEqual([
      "a1",
      "a2",
    ]);
  });
});

describe("fit slides to beats", () => {
  it("uses the beats of every track", () => {
    gallery().updateAudioTrack("a1", { beats: [0, 1, 2] });
    gallery().updateAudioTrack("a2", {
      beats: Array.from({ length: 40 }, (_, i) => i * 0.5),
      startTime: 3,
    });
    gallery().fitSlidesToBeats(2);
    expect(gallery().slides.map((slide) => slide.duration)).toEqual([60, 45]);
    expect(useHistoryStore.getState().undoLabel).toBe("Fit slides to beats");
  });

  it("does nothing when no track has beats", () => {
    gallery().fitSlidesToBeats(2);
    expect(gallery().slides.map((slide) => slide.duration)).toEqual([90, 90]);
  });
});
