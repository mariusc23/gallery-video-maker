import { afterEach, describe, expect, it, vi } from "vitest";

import type { BeatAnalysis } from "@/audio/beatDetection";

import { analyzeBeats } from "@/audio/analyzeBeats";
import {
  recordChange,
  redo,
  replaceDocument,
  undo,
  useHistoryStore,
} from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { makeAudioTrack } from "@/test/fixtures";

import { songsWithoutBeats } from "./beatDetectionStore";

vi.mock("@/audio/analyzeBeats", () => ({ analyzeBeats: vi.fn() }));
vi.mock("@/audio/audioFiles", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/audio/audioFiles")>()),
  createAudioTrack: (file: File, startTime: number) =>
    Promise.resolve(makeAudioTrack(file.name, 30, { file, startTime })),
}));

const analyze = vi.mocked(analyzeBeats);
const RESULT: BeatAnalysis = { beats: [0.5, 1, 1.5], bpm: 120 };

const beatsOf = (id: string) =>
  useGalleryStore.getState().audioTracks.find((track) => track.id === id)
    ?.beats;

afterEach(() => {
  analyze.mockReset();
});

describe("songsWithoutBeats", () => {
  it("skips songs that have beats or were tried before", () => {
    const tracks = [
      makeAudioTrack("new"),
      makeAudioTrack("found", 60, { beats: [] }),
      makeAudioTrack("tried"),
    ];
    expect(
      songsWithoutBeats(tracks, new Set(["tried"])).map((track) => track.id)
    ).toEqual(["new"]);
  });
});

describe("automatic beat detection", () => {
  it("finds beats for the songs of an opened project", async () => {
    analyze.mockResolvedValue(RESULT);
    replaceDocument({
      audioTracks: [
        makeAudioTrack("open-1"),
        makeAudioTrack("open-2", 60, { beats: [2] }),
      ],
      photos: {},
      slides: [],
    });
    await vi.waitFor(() => expect(beatsOf("open-1")).toEqual(RESULT.beats));
    expect(analyze).toHaveBeenCalledTimes(1);
    expect(beatsOf("open-2")).toEqual([2]);
  });

  it("finds beats for songs that are added, without an undo step", async () => {
    analyze.mockResolvedValue(RESULT);
    replaceDocument({ photos: {}, slides: [] });
    await useGalleryStore
      .getState()
      .addAudioTracks([new File(["x"], "added.mp3", { type: "audio/mpeg" })]);
    await vi.waitFor(() => expect(beatsOf("added.mp3")).toEqual(RESULT.beats));
    expect(useHistoryStore.getState().undoLabel).toBe("Add music");
    undo();
    expect(useGalleryStore.getState().audioTracks).toHaveLength(0);
    redo();
    expect(beatsOf("added.mp3")).toEqual(RESULT.beats);
  });

  it("keeps the beats when other changes are undone and redone", async () => {
    analyze.mockResolvedValue(RESULT);
    replaceDocument({
      audioTracks: [makeAudioTrack("undo-1")],
      photos: {},
      slides: [],
    });
    await vi.waitFor(() => expect(beatsOf("undo-1")).toEqual(RESULT.beats));
    const [track] = useGalleryStore.getState().audioTracks;
    recordChange("Change volume", () =>
      useGalleryStore.getState().updateAudioTrack(track.id, { volume: 0.5 })
    );
    undo();
    expect(beatsOf("undo-1")).toEqual(RESULT.beats);
    redo();
    expect(beatsOf("undo-1")).toEqual(RESULT.beats);
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it("finds beats for one song at a time", async () => {
    const pending: ((result: BeatAnalysis) => void)[] = [];
    analyze.mockImplementation(
      () => new Promise((resolve) => pending.push(resolve))
    );
    replaceDocument({
      audioTracks: [makeAudioTrack("queue-1"), makeAudioTrack("queue-2")],
      photos: {},
      slides: [],
    });
    await vi.waitFor(() => expect(analyze).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(analyze).toHaveBeenCalledTimes(1);
    pending[0](RESULT);
    await vi.waitFor(() => expect(analyze).toHaveBeenCalledTimes(2));
    pending[1](RESULT);
    await vi.waitFor(() => expect(beatsOf("queue-2")).toEqual(RESULT.beats));
  });
});
