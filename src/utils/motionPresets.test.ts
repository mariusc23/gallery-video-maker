import { describe, expect, it } from "vitest";

import { makePhoto } from "@/test/fixtures";
import { DEFAULT_SLOT_CROP } from "@/types";

import { createSlotMotion, moveMotion, subjectCenter } from "./motionPresets";

describe("createSlotMotion", () => {
  it("adds no motion for the none preset", () => {
    expect(
      createSlotMotion("none", DEFAULT_SLOT_CROP, makePhoto("p"), 0)
    ).toBeUndefined();
  });

  it("zooms in toward the faces, then out on the next variant", () => {
    const photo = {
      ...makePhoto("p"),
      faces: [{ height: 0.2, width: 0.2, x: 0.6, y: 0.1 }],
    };
    const zoomIn = createSlotMotion("gentle", DEFAULT_SLOT_CROP, photo, 0)!;
    expect(zoomIn.start.scale).toBe(1);
    expect(zoomIn.end.scale).toBeGreaterThan(1);
    expect(zoomIn.end.offsetX).toBeCloseTo(0.4);
    expect(zoomIn.end.offsetY).toBeCloseTo(-0.6);

    const zoomOut = createSlotMotion("gentle", DEFAULT_SLOT_CROP, photo, 1)!;
    expect(zoomOut.start).toEqual(zoomIn.end);
    expect(zoomOut.end).toEqual(zoomIn.start);
  });
});

describe("subjectCenter", () => {
  it("uses the middle of the box around all faces", () => {
    const photo = {
      ...makePhoto("p"),
      faces: [
        { height: 0.1, width: 0.1, x: 0.1, y: 0.2 },
        { height: 0.1, width: 0.1, x: 0.7, y: 0.4 },
      ],
    };
    const center = subjectCenter(photo);
    expect(center.x).toBeCloseTo(0.45);
    expect(center.y).toBeCloseTo(0.35);
  });

  it("falls back to the face center, then to the middle", () => {
    expect(
      subjectCenter({ ...makePhoto("p"), faceCenter: { x: 0.2, y: 0.3 } })
    ).toEqual({ x: 0.2, y: 0.3 });
    expect(subjectCenter(undefined)).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe("moveMotion", () => {
  const facing = (x: number) => ({
    ...makePhoto("p"),
    faces: [{ height: 0.2, width: 0.2, x: x - 0.1, y: 0.4 }],
  });

  it("moves values that came from the crop or the subject", () => {
    const from = {
      crop: { ...DEFAULT_SLOT_CROP, offsetX: 0.2 },
      photo: facing(0.3),
    };
    const to = {
      crop: { ...DEFAULT_SLOT_CROP, offsetX: -0.5 },
      photo: facing(0.8),
    };
    const motion = createSlotMotion("dynamic", from.crop, from.photo, 0)!;
    const moved = moveMotion(motion, from, to);
    expect(moved).toEqual(createSlotMotion("dynamic", to.crop, to.photo, 0));
  });

  it("keeps values set by hand", () => {
    const from = { crop: DEFAULT_SLOT_CROP, photo: facing(0.5) };
    const to = {
      crop: { ...DEFAULT_SLOT_CROP, offsetX: 0.6 },
      photo: facing(0.5),
    };
    const motion = {
      end: { offsetX: 0.35, offsetY: 0, scale: 1.3 },
      start: { offsetX: 0, offsetY: 0, scale: 1 },
    };
    expect(moveMotion(motion, from, to)).toEqual({
      end: { offsetX: 0.35, offsetY: 0, scale: 1.3 },
      start: { offsetX: 0.6, offsetY: 0, scale: 1 },
    });
  });
});
