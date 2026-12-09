import { describe, expect, it } from "vitest";

import type { SlotCropConfig } from "@/types";

import { calculateCropSourceRect } from "./cropUtils";
import {
  canPan,
  drawRects,
  framingAt,
  imagePlacement,
  MAX_MOTION_SCALE,
  motionProgress,
  panFraming,
  regionInView,
  slotImageScale,
  slotViewport,
  stillFraming,
  viewportRect,
} from "./framing";

const landscape = { height: 1000, width: 2000 };
const portrait = { height: 2000, width: 1000 };
const squareTarget = { height: 500, width: 500 };
const cover = (offsetX = 0, offsetY = 0): SlotCropConfig => ({
  objectFit: "cover",
  offsetX,
  offsetY,
});

describe("viewportRect", () => {
  it("is the centred cover crop at scale 1", () => {
    expect(
      viewportRect("cover", { offsetX: 0, offsetY: 0, scale: 1 }, landscape, {
        height: 500,
        width: 500,
      })
    ).toEqual({ height: 1000, width: 1000, x: 500, y: 0 });
  });

  it("shows the right edge at offset +1 and the left edge at -1", () => {
    const right = viewportRect(
      "cover",
      { offsetX: 1, offsetY: 0, scale: 1 },
      landscape,
      squareTarget
    );
    expect(right.x).toBe(1000);
    const left = viewportRect(
      "cover",
      { offsetX: -1, offsetY: 0, scale: 1 },
      landscape,
      squareTarget
    );
    expect(left.x).toBe(0);
  });

  it("shows the bottom edge at offset +1", () => {
    const viewport = viewportRect(
      "cover",
      { offsetX: 0, offsetY: 1, scale: 1 },
      portrait,
      squareTarget
    );
    expect(viewport.y).toBe(1000);
  });

  it("zooms into the cover crop and pans inside the image", () => {
    const viewport = viewportRect(
      "cover",
      { offsetX: 1, offsetY: -1, scale: 2 },
      landscape,
      squareTarget
    );
    expect(viewport).toEqual({ height: 500, width: 500, x: 1500, y: 0 });
  });

  it("holds the whole image centred for contain at scale 1", () => {
    expect(
      viewportRect(
        "contain",
        { offsetX: 1, offsetY: 1, scale: 1 },
        landscape,
        squareTarget
      )
    ).toEqual({ height: 2000, width: 2000, x: 0, y: -500 });
  });

  it("pans a zoomed contain only on the axis where it is inside the image", () => {
    const viewport = viewportRect(
      "contain",
      { offsetX: -1, offsetY: 1, scale: 1.6 },
      landscape,
      squareTarget
    );
    expect(viewport).toEqual({ height: 1250, width: 1250, x: 0, y: -125 });
  });

  it("never zooms out past the cover crop", () => {
    expect(
      viewportRect(
        "cover",
        { offsetX: 0, offsetY: 0, scale: 0.5 },
        landscape,
        squareTarget
      ).width
    ).toBe(1000);
  });
});

describe("preview and export agree", () => {
  it("crops the same source rect in the old helper and the viewport", () => {
    for (const offsetX of [-1, -0.3, 0, 0.6, 1]) {
      const old = calculateCropSourceRect(cover(offsetX), 2000, 1000, 500, 500);
      const viewport = slotViewport(cover(offsetX), 0, landscape, squareTarget);
      expect(old.sourceX).toBeCloseTo(viewport.x);
      expect(old.sourceW).toBeCloseTo(viewport.width);
    }
    expect(
      calculateCropSourceRect(cover(1), 2000, 1000, 500, 500).sourceX
    ).toBe(1000);
  });

  it("places the image so the viewport fills the target", () => {
    const viewport = { height: 500, width: 500, x: 1500, y: 0 };
    expect(imagePlacement(viewport, landscape)).toEqual({
      height: 2,
      width: 4,
      x: -3,
      y: -0,
    });
  });
});

describe("drawRects", () => {
  it("draws the cover viewport over the whole destination", () => {
    const rects = drawRects(
      { height: 1000, width: 1000, x: 1000, y: 0 },
      landscape,
      { height: 500, width: 500, x: 10, y: 20 }
    );
    expect(rects).toEqual({
      dest: { height: 500, width: 500, x: 10, y: 20 },
      source: { height: 1000, width: 1000, x: 1000, y: 0 },
    });
  });

  it("leaves bars around a contained image", () => {
    const rects = drawRects(
      { height: 2000, width: 2000, x: 0, y: -500 },
      landscape,
      { height: 500, width: 500, x: 0, y: 0 }
    );
    expect(rects?.dest).toEqual({ height: 250, width: 500, x: 0, y: 125 });
    expect(rects?.source).toEqual({ height: 1000, width: 2000, x: 0, y: 0 });
  });
});

describe("framingAt", () => {
  const crop: SlotCropConfig = {
    ...cover(0.5, 0),
    motion: {
      end: { offsetX: 1, offsetY: -1, scale: 2.25 },
      start: { offsetX: -1, offsetY: 1, scale: 1 },
    },
  };

  it("uses the crop offsets when there is no motion", () => {
    expect(framingAt(cover(0.5, -0.2), 0.7)).toEqual({
      offsetX: 0.5,
      offsetY: -0.2,
      scale: 1,
    });
  });

  it("uses the still zoom when there is no motion", () => {
    expect(framingAt({ ...cover(0.5, -0.2), scale: 1.5 }, 0.7)).toEqual({
      offsetX: 0.5,
      offsetY: -0.2,
      scale: 1.5,
    });
  });

  it("ignores the still zoom while there is motion", () => {
    expect(framingAt({ ...crop, scale: 2 }, 0)).toEqual(crop.motion!.start);
  });

  it("starts and ends on the motion frames", () => {
    expect(framingAt(crop, 0)).toEqual(crop.motion!.start);
    expect(framingAt(crop, 1)).toEqual(crop.motion!.end);
  });

  it("moves offsets linearly and zooms by an even ratio", () => {
    const middle = framingAt(crop, 0.5);
    expect(middle.offsetX).toBeCloseTo(0);
    expect(middle.offsetY).toBeCloseTo(0);
    expect(middle.scale).toBeCloseTo(1.5);
  });
});

describe("motionProgress", () => {
  it("is the fraction of the slide that has played", () => {
    expect(motionProgress({ frame: 0, frames: 90 })).toBe(0);
    expect(motionProgress({ frame: 45, frames: 90 })).toBe(0.5);
    expect(motionProgress({ frame: 120, frames: 90 })).toBe(1);
    expect(motionProgress({ frame: 3, frames: 0 })).toBe(0);
  });

  it("gives the same progress at every frame rate for the same time", () => {
    expect(motionProgress({ frame: 30, frames: 90 })).toBe(
      motionProgress({ frame: 60, frames: 180 })
    );
  });
});

describe("panFraming", () => {
  it("moves the image with the pointer", () => {
    const framing = { offsetX: 0, offsetY: 0, scale: 1 };
    const moved = panFraming("cover", framing, landscape, squareTarget, {
      x: 0.25,
      y: 0.25,
    });
    expect(moved.offsetX).toBeCloseTo(-0.5);
    expect(moved.offsetY).toBe(0);
  });

  it("reports which axes have room to pan", () => {
    const framing = { offsetX: 0, offsetY: 0, scale: 1 };
    expect(canPan("cover", framing, landscape, squareTarget)).toEqual({
      x: true,
      y: false,
    });
    expect(
      canPan("cover", { ...framing, scale: 2 }, landscape, squareTarget)
    ).toEqual({ x: true, y: true });
  });
});

describe("stillFraming", () => {
  it("is the cover crop when the crop has no zoom", () => {
    expect(stillFraming(cover(0.3, 0))).toEqual({
      offsetX: 0.3,
      offsetY: 0,
      scale: 1,
    });
  });

  it("keeps the zoom between the cover crop and the largest zoom", () => {
    expect(stillFraming({ ...cover(), scale: 10 }).scale).toBe(
      MAX_MOTION_SCALE
    );
    expect(stillFraming({ ...cover(), scale: 0.5 }).scale).toBe(1);
  });
});

describe("slotViewport without motion", () => {
  it("zooms into the slot with the still zoom", () => {
    expect(
      slotViewport({ ...cover(1, 0), scale: 2 }, 0.5, landscape, squareTarget)
    ).toEqual({ height: 500, width: 500, x: 1500, y: 250 });
  });

  it("is the same at every point of the slide", () => {
    const crop = { ...cover(-0.4, 0.6), scale: 1.7 };
    expect(slotViewport(crop, 0, landscape, squareTarget)).toEqual(
      slotViewport(crop, 1, landscape, squareTarget)
    );
  });
});

describe("regionInView", () => {
  const view = { height: 500, width: 500, x: 1000, y: 250 };

  it("gives a box of the image as a share of the view", () => {
    expect(
      regionInView(
        { height: 0.25, width: 0.125, x: 0.5, y: 0.5 },
        landscape,
        view
      )
    ).toEqual({ height: 0.5, width: 0.5, x: 0, y: 0.5 });
  });

  it("goes past the edges for a box outside the view", () => {
    const region = regionInView(
      { height: 0.1, width: 0.1, x: 0, y: 0 },
      landscape,
      view
    );
    expect(region.x + region.width).toBeLessThan(0);
    expect(region.y).toBeLessThan(0);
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
