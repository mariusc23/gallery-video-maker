import { describe, expect, it } from "vitest";

import { makePhoto } from "@/test/fixtures";
import { DEFAULT_SLOT_CROP } from "@/types";

import { createSlotMotion, subjectCenter } from "./motionPresets";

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
