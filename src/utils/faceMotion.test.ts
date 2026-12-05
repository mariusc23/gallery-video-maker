import { describe, expect, it } from "vitest";

import type { FaceBox, Photo } from "@/types";

import { makePhoto } from "@/test/fixtures";
import { DEFAULT_SLOT_CROP } from "@/types";

import { faceMotion, framingAround } from "./faceMotion";
import { viewportRect } from "./framing";

const LANDSCAPE = 16 / 9;
const withFaces = (faces: FaceBox[], aspectRatio = 1.5): Photo => ({
  ...makePhoto("p", aspectRatio),
  faces,
});

// Where the point lands in the viewport of the framing, 0-1 on each axis.
function placeInView(photo: Photo, frame: ReturnType<typeof framingAround>) {
  const view = viewportRect("cover", frame, photo, {
    height: 1,
    width: LANDSCAPE,
  });
  return (point: { x: number; y: number }) => ({
    x: (point.x * photo.width - view.x) / view.width,
    y: (point.y * photo.height - view.y) / view.height,
  });
}

describe("framingAround", () => {
  it("centers the point when the image has room", () => {
    const photo = makePhoto("p", 1.5);
    const frame = framingAround(photo, LANDSCAPE, { x: 0.4, y: 0.45 }, 1.6);
    const place = placeInView(photo, frame)({ x: 0.4, y: 0.45 });
    expect(place.x).toBeCloseTo(0.5);
    expect(place.y).toBeCloseTo(0.5);
  });

  it("stops at the image edge", () => {
    const frame = framingAround(
      makePhoto("p", 1.5),
      LANDSCAPE,
      { x: 0, y: 1 },
      1.5
    );
    expect(frame.offsetX).toBe(-1);
    expect(frame.offsetY).toBe(1);
  });
});

describe("faceMotion", () => {
  it("pans from the left face to the right face", () => {
    const photo = withFaces([
      { height: 0.15, width: 0.1, x: 0.7, y: 0.3 },
      { height: 0.15, width: 0.1, x: 0.1, y: 0.35 },
    ]);
    const motion = faceMotion(DEFAULT_SLOT_CROP, photo, LANDSCAPE, 0);
    expect(motion.start.offsetX).toBeLessThan(motion.end.offsetX);
    expect(motion.start.scale).toBe(motion.end.scale);
    expect(motion.start.scale).toBeGreaterThan(1);
  });

  it("pans the other way for odd variants", () => {
    const photo = withFaces([
      { height: 0.15, width: 0.1, x: 0.1, y: 0.3 },
      { height: 0.15, width: 0.1, x: 0.7, y: 0.3 },
    ]);
    const even = faceMotion(DEFAULT_SLOT_CROP, photo, LANDSCAPE, 0);
    const odd = faceMotion(DEFAULT_SLOT_CROP, photo, LANDSCAPE, 1);
    expect(odd).toEqual({ end: even.start, start: even.end });
  });

  it("pans along the axis where the faces spread most", () => {
    const photo = withFaces(
      [
        { height: 0.1, width: 0.15, x: 0.4, y: 0.05 },
        { height: 0.1, width: 0.15, x: 0.45, y: 0.8 },
      ],
      0.75
    );
    const motion = faceMotion(DEFAULT_SLOT_CROP, photo, LANDSCAPE, 0);
    expect(motion.end.offsetY - motion.start.offsetY).toBeGreaterThan(0.5);
  });

  it("pushes in on faces that stand close together", () => {
    const faces = [
      { height: 0.2, width: 0.12, x: 0.4, y: 0.3 },
      { height: 0.2, width: 0.12, x: 0.5, y: 0.3 },
    ];
    const photo = withFaces(faces);
    const motion = faceMotion(DEFAULT_SLOT_CROP, photo, LANDSCAPE, 0);
    expect(motion.start.scale).toBe(1);
    expect(motion.end.scale).toBeGreaterThan(1);
    const place = placeInView(photo, motion.end)({ x: 0.51, y: 0.4 });
    expect(place.x).toBeCloseTo(0.5, 1);
    expect(place.y).toBeCloseTo(0.5, 1);
  });

  it("frames one face so that it stays in view, within the zoom limit", () => {
    const photo = withFaces([{ height: 0.02, width: 0.015, x: 0.3, y: 0.3 }]);
    const motion = faceMotion(DEFAULT_SLOT_CROP, photo, LANDSCAPE, 0);
    expect(motion.end.scale).toBeLessThanOrEqual(1.8);
    const place = placeInView(photo, motion.end)({ x: 0.3075, y: 0.31 });
    expect(place.x).toBeGreaterThan(0.1);
    expect(place.x).toBeLessThan(0.9);
  });

  it("zooms in from the crop when the photo has no faces", () => {
    const crop = { ...DEFAULT_SLOT_CROP, offsetX: 0.3 };
    const motion = faceMotion(crop, makePhoto("p"), LANDSCAPE, 0);
    expect(motion.start).toEqual({ offsetX: 0.3, offsetY: 0, scale: 1 });
    expect(motion.end.scale).toBeGreaterThan(1);
  });
});
