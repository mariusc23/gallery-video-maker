import { describe, expect, it } from "vitest";

import { makePhoto, makeVideo } from "@/test/fixtures";

import { previewImageSize } from "./previewImages";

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
