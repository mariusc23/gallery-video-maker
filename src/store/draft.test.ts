import { beforeEach, describe, expect, it, vi } from "vitest";

import { makePhoto, makeSlide } from "@/test/fixtures";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import { replaceDocument, undo } from "./history";
import { useGalleryStore } from "./useGalleryStore";

const gallery = () => useGalleryStore.getState();
const JULY_4 = Date.UTC(2026, 6, 4, 10);

vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

beforeEach(() => {
  replaceDocument({
    photos: {
      a: { ...makePhoto("a"), takenAt: JULY_4 + 60_000 },
      b: { ...makePhoto("b"), takenAt: JULY_4 },
    },
    slides: [makeSlide("old", ["a"])],
  });
});

describe("makeDraft", () => {
  it("replaces the timeline and the look, and undoes both in one step", () => {
    gallery().makeDraft({
      aspectRatio: "1:1",
      dropBlurry: true,
      dropDuplicates: true,
      themeId: "calm",
      titles: "none",
    });
    expect(gallery().slides.flatMap((slide) => slide.photoIds)).toEqual([
      "b",
      "a",
    ]);
    expect(gallery().settings).toMatchObject({
      aspectRatio: "1:1",
      themeId: "calm",
    });
    expect(gallery().currentSlideId).toBe(gallery().slides[0].id);

    undo();
    expect(gallery().slides.map((slide) => slide.id)).toEqual(["old"]);
    expect(gallery().settings).toEqual(DEFAULT_PROJECT_SETTINGS);
  });

  it("does nothing for a theme that does not exist", () => {
    gallery().makeDraft({
      aspectRatio: "16:9",
      dropBlurry: false,
      dropDuplicates: false,
      themeId: "missing",
      titles: "day",
    });
    expect(gallery().slides.map((slide) => slide.id)).toEqual(["old"]);
  });
});
