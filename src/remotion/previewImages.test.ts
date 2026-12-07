import { describe, expect, it } from "vitest";

import { makePhoto, makeVideo } from "@/test/fixtures";

import { previewImageSize, slotImageScale } from "./previewImages";

describe("previewImageSize", () => {
  const photo = { ...makePhoto("p"), height: 3000, width: 4000 };

  it("shrinks a large photo to the scale its slot needs, in steps", () => {
    expect(previewImageSize(photo, 0.25)).toEqual({ height: 768, width: 1024 });
  });

  it("keeps the original when a copy would save less than half the pixels", () => {
    expect(previewImageSize(photo, 0.75)).toBeNull();
  });

  it("keeps the original of a type that can have transparency", () => {
    const png = {
      ...photo,
      file: new File(["p"], "p.png", { type: "image/png" }),
    };
    expect(previewImageSize(png, 0.25)).toBeNull();
  });

  it("keeps videos as they are", () => {
    expect(previewImageSize(makeVideo("v", 3), 0.1)).toBeNull();
  });
});

describe("slotImageScale", () => {
  const image = { height: 3000, width: 4000 };
  const rect = { height: 1080, width: 1920, x: 0, y: 0 };

  it("is frame pixels per image pixel for a cover crop", () => {
    const crop = { objectFit: "cover" as const, offsetX: 0, offsetY: 0 };
    expect(slotImageScale(crop, image, rect)).toBeCloseTo(1920 / 4000);
  });

  it("takes the closest zoom of the motion", () => {
    const crop = {
      motion: {
        end: { offsetX: 0, offsetY: 0, scale: 2 },
        start: { offsetX: 0, offsetY: 0, scale: 1 },
      },
      objectFit: "cover" as const,
      offsetX: 0,
      offsetY: 0,
    };
    expect(slotImageScale(crop, image, rect)).toBeCloseTo((2 * 1920) / 4000);
  });
});
