import { describe, expect, it } from "vitest";

import type { FaceBox, LayoutSlot } from "@/types";

import { makePhoto } from "@/test/fixtures";
import { DEFAULT_SLOT_CROP } from "@/types";

import { faceAwareCropOffset, getInitialSlotCrop } from "./cropUtils";

const FULL_SLOT: LayoutSlot = { height: 100, id: "1", width: 100, x: 0, y: 0 };

function face(x: number, width: number): FaceBox {
  return { height: width, width, x, y: 0.3 };
}

function isCut(box: FaceBox, range: { end: number; start: number }) {
  const inside = box.x >= range.start && box.x + box.width <= range.end;
  const outside = box.x + box.width <= range.start || box.x >= range.end;
  return !inside && !outside;
}

function visibleRange(offset: number, size: number) {
  const start = ((offset + 1) / 2) * (1 - size);
  return { end: start + size, start };
}

describe("faceAwareCropOffset", () => {
  it("keeps every face in the slot when the group fits", () => {
    const faces = [face(0.55, 0.1), face(0.75, 0.1)];
    const { offsetX, offsetY } = faceAwareCropOffset(faces, 1.5, 0.75);
    const range = visibleRange(offsetX, 0.5);

    expect(offsetY).toBe(0);
    expect(range.start).toBeLessThanOrEqual(0.55);
    expect(range.end).toBeGreaterThanOrEqual(0.85);
    expect((range.start + range.end) / 2).toBeCloseTo(0.7);
  });

  it("keeps the largest face when the group is too wide for the slot", () => {
    const faces = [face(0.05, 0.08), face(0.7, 0.2)];
    const range = visibleRange(faceAwareCropOffset(faces, 2, 1).offsetX, 0.5);

    expect(range.start).toBeLessThanOrEqual(0.7);
    expect(range.end).toBeGreaterThanOrEqual(0.9);
    expect(faces.some((box) => isCut(box, range))).toBe(false);
  });

  it("moves away from the largest face's center rather than cut a face", () => {
    const largest = face(0.3, 0.15);
    const neighbor = face(0.5, 0.1);
    const distant = face(0.9, 0.1);
    const faces = [largest, neighbor, distant];
    const range = visibleRange(faceAwareCropOffset(faces, 3, 0.9).offsetX, 0.3);

    expect(range.start).toBeLessThanOrEqual(largest.x);
    expect(range.end).toBeGreaterThanOrEqual(largest.x + largest.width);
    expect(faces.some((box) => isCut(box, range))).toBe(false);
  });

  it("centers on a face that is larger than the slot", () => {
    const faces = [face(0.1, 0.1), face(0.5, 0.4)];
    const range = visibleRange(faceAwareCropOffset(faces, 4, 1).offsetX, 0.25);

    expect((range.start + range.end) / 2).toBeCloseTo(0.7);
  });

  it("pans vertically for a portrait photo in a wide slot", () => {
    const faces = [{ height: 0.1, width: 0.3, x: 0.3, y: 0.1 }];
    const { offsetX, offsetY } = faceAwareCropOffset(faces, 0.75, 1.5);

    expect(offsetX).toBe(0);
    expect(offsetY).toBe(-1);
  });

  it("does not pan when the photo has the slot's shape", () => {
    expect(faceAwareCropOffset([face(0.8, 0.1)], 1.5, 1.5)).toEqual({
      offsetX: 0,
      offsetY: 0,
    });
  });
});

describe("getInitialSlotCrop", () => {
  it("centers a photo without faces", () => {
    expect(getInitialSlotCrop(makePhoto("p"), FULL_SLOT)).toEqual(
      DEFAULT_SLOT_CROP
    );
  });

  it("uses the face center of photos from older projects", () => {
    const photo = { ...makePhoto("p", 3), faceCenter: { x: 0.8, y: 0.5 } };
    const crop = getInitialSlotCrop(photo, FULL_SLOT, 1.5);
    const range = visibleRange(crop.offsetX, 0.5);

    expect((range.start + range.end) / 2).toBeCloseTo(0.75);
  });

  it("uses the frame aspect to find the slot shape", () => {
    const photo = { ...makePhoto("p", 1), faces: [face(0.05, 0.1)] };

    expect(getInitialSlotCrop(photo, FULL_SLOT, 16 / 9).offsetX).toBe(0);
    expect(getInitialSlotCrop(photo, FULL_SLOT, 9 / 16).offsetX).toBe(-1);
  });
});
