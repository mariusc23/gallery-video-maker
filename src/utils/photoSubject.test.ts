import { describe, expect, it } from "vitest";

import type { Photo, Slide } from "@/types";

import { findTheme } from "@/data/themes";
import { makePhoto, makeSlide } from "@/test/fixtures";
import { DEFAULT_PROJECT_SETTINGS, DEFAULT_SLOT_CROP } from "@/types";

import { applyTheme } from "./applyTheme";
import { getInitialSlotCrop } from "./cropUtils";
import { createSlotMotion, subjectCenter } from "./motionPresets";
import { withPhotoSubject } from "./photoSubject";

const settings = { ...DEFAULT_PROJECT_SETTINGS, themeId: "energetic" };
const tall: Photo = {
  ...makePhoto("p", 0.75),
  faces: [{ height: 0.1, width: 0.1, x: 0.45, y: 0.05 }],
};

function themed(slides: Slide[], photos: Record<string, Photo>) {
  return applyTheme(
    { audioTracks: [], photos, settings, slides },
    findTheme("energetic")!
  ).slides;
}

describe("withPhotoSubject", () => {
  it("stores the subject so that it wins over the detected faces", () => {
    const { photos } = withPhotoSubject(
      { photos: { p: tall }, settings, slides: [] },
      "p",
      { x: 0.5, y: 0.8 }
    );
    expect(subjectCenter(photos.p)).toEqual({ x: 0.5, y: 0.8 });
  });

  it("makes theme motion again toward the new subject in the same direction", () => {
    const photos = { a: makePhoto("a"), p: tall };
    const slides = themed(
      [makeSlide("one", ["a"]), makeSlide("two", ["p"])],
      photos
    );
    const before = slides[1].slotCrops![0];
    const document = { photos, settings, slides };
    const after = withPhotoSubject(document, "p", { x: 0.5, y: 0.8 });
    const crop = after.slides[1].slotCrops![0];
    const expected = createSlotMotion(
      "dynamic",
      crop,
      after.photos.p,
      1,
      16 / 9
    );
    expect(crop.motion).toEqual(expected);
    expect(crop.motion!.start.scale).toBeGreaterThan(1);
    expect(crop.motion!.start.offsetY).toBeGreaterThan(
      before.motion!.end.offsetY
    );
  });

  it("moves a crop that came from the faces and keeps one set by hand", () => {
    const photos = { p: tall };
    const fromFaces = getInitialSlotCrop(tall, 16 / 9);
    const byHand = { ...DEFAULT_SLOT_CROP, offsetY: 0.3 };
    const slides = [
      { ...makeSlide("one", ["p"]), slotCrops: [fromFaces] },
      { ...makeSlide("two", ["p"]), slotCrops: [byHand] },
    ];
    const after = withPhotoSubject({ photos, settings, slides }, "p", {
      x: 0.5,
      y: 0.9,
    });
    expect(after.slides[0].slotCrops![0].offsetY).toBe(1);
    expect(after.slides[1].slotCrops![0]).toEqual(byHand);
  });

  it("keeps motion values set by hand", () => {
    const motion = {
      end: { offsetX: 0.5, offsetY: 0.2, scale: 1.4 },
      start: { offsetX: -0.5, offsetY: 0.2, scale: 1.4 },
    };
    const slides = [
      {
        ...makeSlide("one", ["p"]),
        slotCrops: [{ ...DEFAULT_SLOT_CROP, motion }],
      },
    ];
    const after = withPhotoSubject(
      { photos: { p: tall }, settings, slides },
      "p",
      {
        x: 0.2,
        y: 0.2,
      }
    );
    expect(after.slides[0].slotCrops![0].motion).toEqual(motion);
  });

  it("goes back to the detected faces when the subject is cleared", () => {
    const photos = { p: tall };
    const slides = themed([makeSlide("one", ["p"])], photos);
    const set = withPhotoSubject({ photos, settings, slides }, "p", {
      x: 0.5,
      y: 0.8,
    });
    const cleared = withPhotoSubject({ ...set, settings }, "p", undefined);
    expect(cleared.photos.p.subject).toBeUndefined();
    expect(cleared.slides[0].slotCrops).toEqual(slides[0].slotCrops);
  });

  it("leaves slides without the photo alone", () => {
    const photos = { a: makePhoto("a"), p: tall };
    const slides = [makeSlide("one", ["a"])];
    const after = withPhotoSubject({ photos, settings, slides }, "p", {
      x: 0.5,
      y: 0.5,
    });
    expect(after.slides[0]).toBe(slides[0]);
  });
});
