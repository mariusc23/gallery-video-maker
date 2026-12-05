import { describe, expect, it } from "vitest";

import { makePhoto, makeSlide } from "@/test/fixtures";

import { adaptSlidesToAspect, layoutSuitsAspect } from "./aspectAdapt";
import { PLAIN_SLOTS } from "./slotBoxes";

const photos = {
  face: { ...makePhoto("face", 1.5), faceCenter: { x: 0.9, y: 0.5 } },
  p: makePhoto("p", 1.5),
};

describe("adaptSlidesToAspect", () => {
  it("swaps columns for rows when the frame turns vertical", () => {
    const [slide] = adaptSlidesToAspect(
      [makeSlide("a", ["p", "face"], "split-horizontal")],
      photos,
      "9:16",
      PLAIN_SLOTS
    );
    expect(slide.layoutId).toBe("split-vertical");
  });

  it("keeps layouts that suit the new frame", () => {
    const [slide] = adaptSlidesToAspect(
      [makeSlide("a", ["p", "p", "p", "p"], "grid-4")],
      photos,
      "9:16",
      PLAIN_SLOTS
    );
    expect(slide.layoutId).toBe("grid-4");
  });

  it("falls back to a suitable layout with the same photo count", () => {
    const [slide] = adaptSlidesToAspect(
      [makeSlide("a", ["p", "p", "p"], "grid-3-horizontal")],
      photos,
      "1:1",
      PLAIN_SLOTS
    );
    expect(slide.photoIds).toHaveLength(3);
    expect(layoutSuitsAspect(slide.layoutId, "1:1")).toBe(true);
  });

  it("keeps the framing of photos without faces", () => {
    const slide = {
      ...makeSlide("a", ["p"]),
      slotCrops: [{ objectFit: "cover" as const, offsetX: -0.6, offsetY: 0 }],
    };
    const [adapted] = adaptSlidesToAspect([slide], photos, "9:16", PLAIN_SLOTS);
    expect(adapted.slotCrops?.[0].offsetX).toBe(-0.6);
  });

  it("re-centres photos on their faces and moves their motion along", () => {
    const slide = {
      ...makeSlide("a", ["face"]),
      slotCrops: [
        {
          motion: {
            end: { offsetX: 0, offsetY: 0, scale: 1.2 },
            start: { offsetX: 0, offsetY: 0, scale: 1 },
          },
          muted: true,
          objectFit: "cover" as const,
          offsetX: 0,
          offsetY: 0,
        },
      ],
    };
    const [adapted] = adaptSlidesToAspect([slide], photos, "9:16", PLAIN_SLOTS);
    const crop = adapted.slotCrops![0];
    expect(crop).toMatchObject({ muted: true, objectFit: "cover" });
    expect(crop.offsetX).toBeCloseTo(1);
    expect(crop.motion).toEqual({
      end: { offsetX: crop.offsetX, offsetY: 0, scale: 1.2 },
      start: { offsetX: crop.offsetX, offsetY: 0, scale: 1 },
    });
  });
});
