import { describe, expect, it } from "vitest";

import type { LayoutSlot } from "@/types";

import { makePhoto } from "@/test/fixtures";

import {
  faceCenterOf,
  normalizeFaceBoxes,
  orderPhotosForSlots,
  widthDemand,
} from "./faces";

const NARROW: LayoutSlot = { height: 100, id: "1", width: 33.33, x: 0, y: 0 };
const WIDE: LayoutSlot = { height: 100, id: "2", width: 66.67, x: 33.33, y: 0 };

describe("normalizeFaceBoxes", () => {
  it("divides by the image size and clips boxes at the edges", () => {
    const [box] = normalizeFaceBoxes(
      [{ height: 100, originX: -50, originY: 300, width: 200 }],
      1000,
      500
    );
    expect(box.x).toBe(0);
    expect(box.width).toBeCloseTo(0.15);
    expect(box.y).toBeCloseTo(0.6);
    expect(box.height).toBeCloseTo(0.2);
  });
});

describe("faceCenterOf", () => {
  it("averages the face centers", () => {
    const center = faceCenterOf([
      { height: 0.2, width: 0.2, x: 0, y: 0 },
      { height: 0.2, width: 0.2, x: 0.6, y: 0.4 },
    ]);
    expect(center?.x).toBeCloseTo(0.4);
    expect(center?.y).toBeCloseTo(0.3);
  });

  it("is undefined without faces", () => {
    expect(faceCenterOf([])).toBeUndefined();
  });
});

describe("widthDemand", () => {
  it("is the photo shape for a single face", () => {
    const photo = {
      ...makePhoto("p", 1.5),
      faces: [{ height: 0.3, width: 0.2, x: 0.4, y: 0.2 }],
    };
    expect(widthDemand(photo)).toBe(1.5);
  });

  it("is the group shape for faces side by side in a portrait photo", () => {
    const photo = {
      ...makePhoto("p", 0.75),
      faces: [
        { height: 0.1, width: 0.2, x: 0, y: 0.4 },
        { height: 0.1, width: 0.2, x: 0.8, y: 0.4 },
      ],
    };
    expect(widthDemand(photo)).toBeCloseTo(7.5);
  });
});

describe("orderPhotosForSlots", () => {
  it("puts the photo with the wider face group into the wider slot", () => {
    const single = {
      ...makePhoto("single", 0.75),
      faces: [{ height: 0.2, width: 0.2, x: 0.4, y: 0.3 }],
    };
    const group = {
      ...makePhoto("group", 0.75),
      faces: [
        { height: 0.15, width: 0.2, x: 0.05, y: 0.3 },
        { height: 0.15, width: 0.2, x: 0.4, y: 0.3 },
        { height: 0.15, width: 0.2, x: 0.75, y: 0.3 },
      ],
    };

    expect(
      orderPhotosForSlots([group, single], [NARROW, WIDE], 16 / 9).map(
        (photo) => photo.id
      )
    ).toEqual(["single", "group"]);
  });

  it("keeps the order when the photos need the same width", () => {
    const a = makePhoto("a", 1);
    const b = makePhoto("b", 1);
    expect(orderPhotosForSlots([a, b], [WIDE, NARROW], 16 / 9)).toEqual([a, b]);
  });
});
