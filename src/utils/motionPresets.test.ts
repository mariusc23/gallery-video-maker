import { describe, expect, it } from "vitest";

import type { MotionFrame } from "@/types";

import { makePhoto } from "@/test/fixtures";
import { DEFAULT_SLOT_CROP } from "@/types";

import { MAX_MOTION_SCALE, viewportRect } from "./framing";
import {
  createSlotMotion,
  motionFromStill,
  moveMotion,
  subjectCenter,
} from "./motionPresets";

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
    expect(zoomIn.end.offsetX).toBeGreaterThan(0);
    expect(zoomIn.end.offsetY).toBeLessThan(0);

    const zoomOut = createSlotMotion("gentle", DEFAULT_SLOT_CROP, photo, 1)!;
    expect(zoomOut.start).toEqual(zoomIn.end);
    expect(zoomOut.end).toEqual(zoomIn.start);
  });

  it("moves the view toward a far subject by no more than the limit", () => {
    const photo = {
      ...makePhoto("p", 0.75),
      faces: [{ height: 0.1, width: 0.1, x: 0.85, y: 0.05 }],
    };
    const motion = createSlotMotion(
      "dynamic",
      DEFAULT_SLOT_CROP,
      photo,
      0,
      16 / 9
    )!;
    const target = { height: 1, width: 16 / 9 };
    const view = (frame: MotionFrame) =>
      viewportRect("cover", frame, photo, target);
    const wide = view({ offsetX: 0, offsetY: 0, scale: 1 });
    const from = view(motion.start);
    const to = view(motion.end);
    const moved = to.y + to.height / 2 - (from.y + from.height / 2);
    expect(moved).toBeLessThan(0);
    expect(Math.abs(moved)).toBeLessThanOrEqual(0.1 * wide.height + 1e-6);
  });

  it("zooms less in a smaller slot", () => {
    const photo = makePhoto("p");
    const full = createSlotMotion("dynamic", DEFAULT_SLOT_CROP, photo, 0)!;
    const quarter = createSlotMotion(
      "dynamic",
      DEFAULT_SLOT_CROP,
      photo,
      0,
      16 / 9,
      0.25
    )!;
    expect(full.end.scale).toBeCloseTo(1.2);
    expect(quarter.end.scale).toBeCloseTo(1.1);
  });

  it("keeps the zoom toward a small face within the limit", () => {
    const photo = {
      ...makePhoto("p"),
      faces: [{ height: 0.02, width: 0.015, x: 0.3, y: 0.3 }],
    };
    const motion = createSlotMotion("faces", DEFAULT_SLOT_CROP, photo, 0)!;
    expect(motion.end.scale).toBeCloseTo(1.3);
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

  it("keeps a limited pan in the same place between crop and subject", () => {
    const from = { crop: DEFAULT_SLOT_CROP, photo: facing(0.8) };
    const to = { crop: DEFAULT_SLOT_CROP, photo: facing(0.2) };
    const motion = {
      end: { offsetX: 0.3, offsetY: 0, scale: 1.2 },
      start: { offsetX: 0, offsetY: 0, scale: 1 },
    };
    expect(moveMotion(motion, from, to).end.offsetX).toBeCloseTo(-0.3);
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

describe("motionFromStill", () => {
  const photo = {
    ...makePhoto("p"),
    faces: [{ height: 0.2, width: 0.2, x: 0.6, y: 0.1 }],
  };

  it("starts on the crop when the still has no zoom", () => {
    const crop = { ...DEFAULT_SLOT_CROP, offsetX: 0.4 };
    const motion = motionFromStill(crop, photo)!;
    expect(motion.start).toEqual({ offsetX: 0.4, offsetY: 0, scale: 1 });
    expect(motion.end.scale).toBeGreaterThan(1);
  });

  it("starts on a zoomed still and zooms in without a pan", () => {
    const crop = { ...DEFAULT_SLOT_CROP, offsetX: -0.5, scale: 2 };
    const motion = motionFromStill(crop, photo)!;
    expect(motion.start).toEqual({ offsetX: -0.5, offsetY: 0, scale: 2 });
    expect(motion.end.offsetX).toBe(-0.5);
    expect(motion.end.scale).toBeGreaterThan(2);
  });

  it("zooms out from a still at the largest zoom", () => {
    const crop = { ...DEFAULT_SLOT_CROP, scale: MAX_MOTION_SCALE };
    const motion = motionFromStill(crop, photo)!;
    expect(motion.start.scale).toBe(MAX_MOTION_SCALE);
    expect(motion.end.scale).toBeLessThan(MAX_MOTION_SCALE);
  });
});
