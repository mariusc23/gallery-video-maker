import { beforeEach, describe, expect, it, vi } from "vitest";

import { makePhoto, makeSlide } from "@/test/fixtures";
import { DEFAULT_ARRANGE_OPTIONS } from "@/utils/arrangeByDate";

import { replaceDocument, undo } from "./history";
import { useGalleryStore } from "./useGalleryStore";

const gallery = () => useGalleryStore.getState();

vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

const NO_TITLES = { ...DEFAULT_ARRANGE_OPTIONS, titlePerDay: false };

beforeEach(() => {
  replaceDocument({
    photos: {
      early: { ...makePhoto("early"), takenAt: Date.UTC(2026, 6, 4, 9) },
      late: { ...makePhoto("late"), takenAt: Date.UTC(2026, 6, 4, 18) },
    },
    slides: [makeSlide("s1", ["late"])],
  });
});

describe("arrangePhotosByDate", () => {
  it("replaces the timeline with slides in capture order", () => {
    gallery().arrangePhotosByDate(["late", "early"], NO_TITLES, "replace");
    expect(gallery().slides.map((slide) => slide.photoIds)).toEqual([
      ["early"],
      ["late"],
    ]);
  });

  it("adds the slides after the existing ones", () => {
    gallery().arrangePhotosByDate(["early"], NO_TITLES, "append");
    expect(gallery().slides.map((slide) => slide.photoIds)).toEqual([
      ["late"],
      ["early"],
    ]);
  });

  it("is one step to undo", () => {
    gallery().arrangePhotosByDate(["late", "early"], NO_TITLES, "replace");
    undo();
    expect(gallery().slides.map((slide) => slide.id)).toEqual(["s1"]);
  });
});

describe("updatePhotoMetadata", () => {
  it("replaces the photo with a copy that has the metadata", () => {
    const before = gallery().photos.early;
    gallery().updatePhotoMetadata({ early: { hash: "00ff00ff00ff00ff" } });

    expect(gallery().photos.early).not.toBe(before);
    expect(gallery().photos.early).toMatchObject({
      hash: "00ff00ff00ff00ff",
      url: before.url,
    });
    undo();
    expect(gallery().photos.early).toBe(before);
  });

  it("ignores photos that were removed during the analysis", () => {
    const photos = gallery().photos;
    gallery().updatePhotoMetadata({ gone: { hash: "00ff00ff00ff00ff" } });
    expect(gallery().photos).toBe(photos);
  });
});
