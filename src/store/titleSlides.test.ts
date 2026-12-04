import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  COLLAGE_LAYOUTS,
  isTitleSlide,
  layoutsForAspect,
} from "@/data/layouts";
import { makePhoto, makeSlide } from "@/test/fixtures";
import { splitSlidesForLayout } from "@/utils/batchEditUtils";
import { normalizeSlides } from "@/utils/clipTiming";
import { makeTitleSlide } from "@/utils/titleSlides";

import { replaceDocument, undo } from "./history";
import { useGalleryStore } from "./useGalleryStore";

const gallery = () => useGalleryStore.getState();
const slideIds = () => gallery().slides.map((slide) => slide.id);

vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

const title = makeTitleSlide({ text: "Day one" }, { id: "t1" });

beforeEach(() => {
  replaceDocument({
    photos: {
      p1: makePhoto("p1"),
      p2: makePhoto("p2"),
      p3: makePhoto("p3"),
    },
    slides: [
      makeSlide("s1", ["p1"]),
      title,
      makeSlide("s2", ["p2"]),
      makeSlide("s3", ["p3"]),
    ],
  });
});

describe("title slides", () => {
  it("are not offered as a layout for photo slides", () => {
    expect(COLLAGE_LAYOUTS.some((layout) => layout.id === "title")).toBe(true);
    for (const aspect of ["16:9", "9:16", "1:1"] as const) {
      expect(layoutsForAspect(aspect).some((l) => l.photoCount === 0)).toBe(
        false
      );
    }
  });

  it("survive when media is removed from the library", () => {
    gallery().removePhotos(["p1"]);
    expect(slideIds()).toEqual(["t1", "s2", "s3"]);
  });

  it("keep slides that still show other media when media is removed", () => {
    replaceDocument({
      photos: { p1: makePhoto("p1"), p2: makePhoto("p2") },
      slides: [makeSlide("pair", ["p1", "p2"], "split-horizontal")],
    });
    gallery().removePhotos(["p1"]);
    expect(slideIds()).toEqual(["pair"]);
  });

  it("stay in place when a selection that includes them changes layout", () => {
    gallery().batchChangeLayout(["s1", "t1", "s2"], "split-horizontal");
    const slides = gallery().slides;
    expect(slides.map((slide) => slide.layoutId)).toEqual([
      "split-horizontal",
      "title",
      "single",
    ]);
    expect(slides[0].photoIds).toEqual(["p1", "p2"]);
    expect(slides[1]).toBe(title);
    expect(gallery().selectedSlideIds.has("t1")).toBe(true);
  });

  it("cannot be the target of a batch layout change", () => {
    const before = gallery().slides;
    gallery().batchChangeLayout(["s1", "s2"], "title");
    expect(gallery().slides).toBe(before);
  });

  it("cannot be created from photos", () => {
    const before = gallery().slides;
    gallery().createSlidesFromPhotos(["p1"], "title");
    expect(gallery().slides).toBe(before);
  });

  it("are left alone when slides are split for a smaller layout", () => {
    const pair = makeSlide("pair", ["p1", "p2"], "split-horizontal");
    const result = splitSlidesForLayout([title, pair], "single");
    expect(result[0]).toBe(title);
    expect(result.slice(1).map((slide) => slide.photoIds)).toEqual([
      ["p1"],
      ["p2"],
    ]);
    expect(splitSlidesForLayout([title], "title")).toEqual([title]);
  });

  it("keep their duration when slides are normalized", () => {
    expect(normalizeSlides([title], {})).toEqual([title]);
  });
});

describe("batch layout change with captions", () => {
  it("keeps the first caption of the media on each new slide", () => {
    replaceDocument({
      photos: { p1: makePhoto("p1"), p2: makePhoto("p2") },
      slides: [
        makeSlide("s1", ["p1"]),
        {
          ...makeSlide("s2", ["p2"]),
          caption: { position: "top", text: "Beach" },
        },
      ],
    });
    gallery().batchChangeLayout(["s1", "s2"], "split-horizontal");
    expect(gallery().slides).toHaveLength(1);
    expect(gallery().slides[0].caption).toEqual({
      position: "top",
      text: "Beach",
    });
  });
});

describe("insertTitleSlide", () => {
  it("adds a title slide after the given slide and selects it", () => {
    const id = gallery().insertTitleSlide("s2", { text: "Day two" });
    expect(slideIds()).toEqual(["s1", "t1", "s2", id, "s3"]);
    const slide = gallery().slides[3];
    expect(isTitleSlide(slide)).toBe(true);
    expect(slide.photoIds).toEqual([]);
    expect(slide.caption).toEqual({ position: "center", text: "Day two" });
    expect(gallery().currentSlideId).toBe(id);
  });

  it("adds the title slide at the end when no slide is given", () => {
    const id = gallery().insertTitleSlide(null);
    expect(slideIds().at(-1)).toBe(id);
  });

  it("can be undone", () => {
    gallery().insertTitleSlide(null);
    undo();
    expect(slideIds()).toEqual(["s1", "t1", "s2", "s3"]);
  });
});

describe("updateCaptions", () => {
  it("changes only slides that have a caption", () => {
    gallery().updateCaptions(["s1", "t1"], { position: "top" });
    expect(gallery().slides[0].caption).toBeUndefined();
    expect(gallery().slides[1].caption?.position).toBe("top");
    expect(gallery().slides[1].caption?.text).toBe("Day one");
  });
});
