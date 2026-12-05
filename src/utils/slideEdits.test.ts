import { describe, expect, it } from "vitest";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { makePhoto, makeSlide } from "@/test/fixtures";
import { makeTitleSlide } from "@/utils/titleSlides";

import { getInitialSlotCrop, slotAspectRatio } from "./cropUtils";
import {
  fillEmptySlots,
  moveSlidesTo,
  newPhotoSlide,
  relayoutSlides,
  slideAtFrame,
  slidesFromPhotos,
  withSlotCrop,
} from "./slideEdits";
import { PLAIN_SLOTS } from "./slotBoxes";

const layout = (id: string) => COLLAGE_LAYOUTS.find((l) => l.id === id)!;
const ids = (slides: { id: string }[]) => slides.map((slide) => slide.id);
const counter = () => {
  let next = 0;
  return () => `new${++next}`;
};

describe("fillEmptySlots", () => {
  it("puts the photos into empty slots of the selected slides only", () => {
    const slides = [
      makeSlide("a", ["p1", ""], "split-horizontal"),
      makeSlide("b", ["", ""], "split-horizontal"),
    ];
    const filled = fillEmptySlots(slides, new Set(["a"]), ["x", "y"]);
    expect(filled[0].photoIds).toEqual(["p1", "x"]);
    expect(filled[1]).toBe(slides[1]);
  });
});

describe("moveSlidesTo", () => {
  const slides = ["a", "b", "c", "d", "e"].map((id) => makeSlide(id, []));

  it("keeps the order of the moved slides", () => {
    expect(ids(moveSlidesTo(slides, new Set(["b", "d"]), 0))).toEqual([
      "b",
      "d",
      "a",
      "c",
      "e",
    ]);
  });

  it("counts the target among the slides that stay", () => {
    expect(ids(moveSlidesTo(slides, new Set(["a"]), 3))).toEqual([
      "b",
      "c",
      "a",
      "d",
      "e",
    ]);
  });

  it("moves to the end when the target is past it", () => {
    expect(ids(moveSlidesTo(slides, new Set(["a"]), 99))).toEqual([
      "b",
      "c",
      "d",
      "e",
      "a",
    ]);
  });
});

describe("newPhotoSlide", () => {
  it("crops around the faces in the slot as it is with the gap", () => {
    const photo = {
      ...makePhoto("p", 1.5),
      faces: [{ height: 0.2, width: 0.1, x: 0.55, y: 0.4 }],
    };
    const pair = layout("split-horizontal");
    const look = { collageGap: 0.06, cornerRadius: 0 };
    const slide = newPhotoSlide(
      "s",
      pair,
      ["p"],
      { p: photo },
      {
        aspect: 16 / 9,
        look,
      }
    );
    const withGap = getInitialSlotCrop(
      photo,
      slotAspectRatio(pair.slots[0], 16 / 9, look)
    );
    const withoutGap = getInitialSlotCrop(
      photo,
      slotAspectRatio(pair.slots[0], 16 / 9)
    );
    expect(slide.slotCrops?.[0]).toEqual(withGap);
    expect(withGap.offsetX).not.toBeCloseTo(withoutGap.offsetX, 3);
  });
});

describe("relayoutSlides", () => {
  it("flows the photos into new slides at the place of the first one", () => {
    const slides = [
      makeSlide("before", ["p0"]),
      makeSlide("a", ["p1"]),
      makeSlide("b", ["p2"]),
      makeSlide("c", ["p3"]),
    ];
    const result = relayoutSlides(
      slides,
      ["a", "b", "c"],
      layout("split-horizontal"),
      counter()
    )!;
    expect(ids(result.slides)).toEqual(["before", "new1", "new2"]);
    expect(result.slides[1].photoIds).toEqual(["p1", "p2"]);
    expect(result.slides[2].photoIds).toEqual(["p3", ""]);
    expect(result.firstNewSlideId).toBe("new1");
  });

  it("keeps a caption with the photo it was on", () => {
    const captioned = {
      ...makeSlide("b", ["p2"]),
      caption: { position: "bottom" as const, text: "Hi" },
    };
    const result = relayoutSlides(
      [makeSlide("a", ["p1"]), captioned, makeSlide("c", ["p3"])],
      ["a", "b", "c"],
      layout("single"),
      counter()
    )!;
    expect(result.slides.map((slide) => slide.caption?.text)).toEqual([
      undefined,
      "Hi",
      undefined,
    ]);
  });

  it("leaves title slides in place and selected", () => {
    const title = makeTitleSlide({}, { id: "t" });
    const result = relayoutSlides(
      [title, makeSlide("a", ["p1"])],
      ["t", "a"],
      layout("single"),
      counter()
    )!;
    expect(ids(result.slides)).toEqual(["t", "new1"]);
    expect([...result.selectedSlideIds].sort()).toEqual(["new1", "t"]);
  });

  it("does nothing for title slides alone", () => {
    const title = makeTitleSlide({}, { id: "t" });
    expect(relayoutSlides([title], ["t"], layout("single"), counter())).toBe(
      null
    );
  });
});

describe("slideAtFrame", () => {
  const slides = [makeSlide("a", []), makeSlide("b", [])];

  it("finds the slide that holds the frame", () => {
    expect(slideAtFrame(slides, 0)?.id).toBe("a");
    expect(slideAtFrame(slides, 90)?.id).toBe("b");
    expect(slideAtFrame(slides, 180)).toBe(null);
  });
});

describe("slidesFromPhotos", () => {
  it("chunks photos into slides with empty slots at the end", () => {
    const photos = { p1: makePhoto("p1"), p2: makePhoto("p2") };
    const slides = slidesFromPhotos(
      ["p1", "p2", "p1"],
      layout("split-horizontal"),
      photos,
      { aspect: 16 / 9, look: PLAIN_SLOTS },
      counter()
    );
    expect(slides.map((slide) => slide.photoIds)).toEqual([
      ["p1", "p2"],
      ["p1", ""],
    ]);
    expect(slides[1].slotCrops).toHaveLength(2);
  });
});

describe("withSlotCrop", () => {
  it("adds default crops up to the slot it changes", () => {
    const slide = { ...makeSlide("a", ["p1"]), slotCrops: undefined };
    const updated = withSlotCrop(slide, 1, { offsetX: 0.5 });
    expect(updated.slotCrops).toEqual([
      { objectFit: "cover", offsetX: 0, offsetY: 0 },
      { objectFit: "cover", offsetX: 0.5, offsetY: 0 },
    ]);
  });
});
