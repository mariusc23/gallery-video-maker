import { describe, expect, it } from "vitest";

import { makePhoto, makeSlide } from "@/test/fixtures";

import {
  applyMotionToSlides,
  directedMotion,
  slideSlotAspect,
} from "./motionEditing";

const crop = { objectFit: "cover" as const, offsetX: 0.2, offsetY: -0.4 };

describe("directedMotion", () => {
  it("zooms in from the crop and zooms out to it", () => {
    const zoomIn = directedMotion("zoomIn", crop, undefined);
    expect(zoomIn.start).toEqual({ offsetX: 0.2, offsetY: -0.4, scale: 1 });
    expect(zoomIn.end.scale).toBeGreaterThan(1);
    const zoomOut = directedMotion("zoomOut", crop, undefined);
    expect(zoomOut.start).toEqual(zoomIn.end);
    expect(zoomOut.end).toEqual(zoomIn.start);
  });

  it("moves the view from the right edge to the left edge to pan left", () => {
    const motion = directedMotion("panLeft", crop, undefined);
    expect(motion.start.offsetX).toBe(1);
    expect(motion.end.offsetX).toBe(-1);
    expect(motion.start.offsetY).toBe(-0.4);
    expect(motion.start.scale).toBeGreaterThan(1);
  });

  it("moves the view from the top edge to the bottom edge to pan down", () => {
    const motion = directedMotion("panDown", crop, undefined);
    expect(motion.start.offsetY).toBe(-1);
    expect(motion.end.offsetY).toBe(1);
  });

  it("zooms toward the faces as far as the image edge allows", () => {
    const photo = {
      ...makePhoto("p"),
      faces: [{ height: 0.1, width: 0.1, x: 0.85, y: 0.45 }],
    };
    const motion = directedMotion("faces", crop, photo);
    expect(motion.end.offsetX).toBe(1);
    expect(motion.end.scale).toBeGreaterThan(motion.start.scale);
  });
});

describe("applyMotionToSlides", () => {
  it("moves the photos of a slide one way and alternates between slides", () => {
    const photos = { a: makePhoto("a"), b: makePhoto("b"), c: makePhoto("c") };
    const slides = applyMotionToSlides(
      [
        makeSlide("one", ["a", "b"], "split-horizontal"),
        makeSlide("two", ["c"]),
      ],
      photos,
      "gentle"
    );
    const scales = slides.flatMap((slide) =>
      slide.slotCrops!.map((slotCrop) => [
        slotCrop.motion!.start.scale,
        slotCrop.motion!.end.scale,
      ])
    );
    expect(scales[0][1]).toBeGreaterThan(scales[0][0]);
    expect(scales[1][1]).toBeGreaterThan(scales[1][0]);
    expect(scales[2][1]).toBeLessThan(scales[2][0]);
  });

  it("removes motion with the none preset and skips empty slots", () => {
    const photos = { a: makePhoto("a") };
    const [slide] = applyMotionToSlides(
      [makeSlide("one", ["a", ""], "split-horizontal")],
      photos,
      "none"
    );
    expect(slide.slotCrops?.[0].motion).toBeUndefined();
    expect(slide.slotCrops?.[1]).not.toHaveProperty("motion");
  });
});

describe("slideSlotAspect", () => {
  const pair = makeSlide("pair", ["a", "b"], "split-horizontal");

  it("is the aspect of the slot in the frame", () => {
    expect(slideSlotAspect(pair, 0, 16 / 9)).toBeCloseTo(960 / 1080);
  });

  it("follows the space between photos", () => {
    const look = { collageGap: 0.06, cornerRadius: 0 };
    expect(slideSlotAspect(pair, 0, 16 / 9, look)).toBeCloseTo(862.8 / 950.4);
  });
});
