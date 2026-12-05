import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeAudioTrack, makePhoto, makeSlide } from "@/test/fixtures";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import { recordChange, redo, replaceDocument, undo } from "./history";
import { useGalleryStore } from "./useGalleryStore";

const gallery = () => useGalleryStore.getState();

const revokeObjectURL = vi
  .spyOn(URL, "revokeObjectURL")
  .mockImplementation(() => {});

beforeEach(() => {
  replaceDocument({
    photos: { p1: makePhoto("p1") },
    slides: [makeSlide("s1", ["p1"])],
  });
  revokeObjectURL.mockClear();
});

afterEach(() => {
  revokeObjectURL.mockClear();
});

describe("project document", () => {
  it("fills in default settings and no audio when a document has none", () => {
    expect(gallery().settings).toEqual(DEFAULT_PROJECT_SETTINGS);
    expect(gallery().audioTracks).toEqual([]);
  });

  it("keeps saved settings and adds defaults for fields that are missing", () => {
    replaceDocument({
      photos: {},
      settings: { aspectRatio: "9:16" },
      slides: [],
    });
    expect(gallery().settings).toEqual({
      ...DEFAULT_PROJECT_SETTINGS,
      aspectRatio: "9:16",
    });
  });

  it("undoes and redoes a settings change", () => {
    gallery().updateSettings({ aspectRatio: "1:1" });
    expect(gallery().settings.aspectRatio).toBe("1:1");
    undo();
    expect(gallery().settings.aspectRatio).toBe("16:9");
    redo();
    expect(gallery().settings.aspectRatio).toBe("1:1");
  });

  it("makes separate undo steps for different caption style fields", () => {
    const style = gallery().settings.captionStyle;
    gallery().updateSettings({ captionStyle: { ...style, shadow: false } });
    gallery().updateSettings({
      captionStyle: { ...gallery().settings.captionStyle, background: true },
    });
    undo();
    expect(gallery().settings.captionStyle).toEqual({
      ...style,
      shadow: false,
    });
  });

  it("undoes and redoes an audio track change", () => {
    const track = makeAudioTrack("a1");
    recordChange("Add music", () =>
      useGalleryStore.setState({ audioTracks: [track] })
    );
    undo();
    expect(gallery().audioTracks).toEqual([]);
    redo();
    expect(gallery().audioTracks).toEqual([track]);
  });

  it("keeps the audio URL while an edited copy of the track still uses it", () => {
    const track = makeAudioTrack("a1");
    recordChange("Add music", () =>
      useGalleryStore.setState({ audioTracks: [track] })
    );
    recordChange("Change volume", () =>
      useGalleryStore.setState({ audioTracks: [{ ...track, volume: 0.5 }] })
    );
    replaceDocument({
      audioTracks: [{ ...track, volume: 0.2 }],
      photos: {},
      slides: [],
    });
    expect(revokeObjectURL).not.toHaveBeenCalledWith("blob:a1");
  });

  it("revokes the audio URL when no document uses the track", () => {
    recordChange("Add music", () =>
      useGalleryStore.setState({ audioTracks: [makeAudioTrack("a1")] })
    );
    replaceDocument({ photos: {}, slides: [] });
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:a1");
  });
});
