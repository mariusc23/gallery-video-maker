import { describe, expect, it } from "vitest";

import { boxRadius, gaussianBlur, type Pixels } from "./boxBlur";

function image(
  width: number,
  height: number,
  value: (x: number, y: number) => number
): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      data.fill(value(x, y), offset, offset + 3);
      data[offset + 3] = 255;
    }
  }
  return { data, height, width };
}

function red(pixels: Pixels, x: number, y: number): number {
  return pixels.data[(y * pixels.width + x) * 4];
}

describe("boxRadius", () => {
  it("gives boxes whose three passes add up to the variance", () => {
    expect(boxRadius(4)).toBe(4);
    expect(boxRadius(10)).toBe(10);
    expect(boxRadius(0.3)).toBe(0);
  });
});

describe("gaussianBlur", () => {
  it("keeps a flat image flat up to its edges", () => {
    const pixels = image(20, 10, () => 200);
    gaussianBlur(pixels, 3);
    expect(new Set(pixels.data)).toEqual(new Set([200, 255]));
  });

  it("turns a hard edge into a smooth ramp", () => {
    const pixels = image(40, 4, (x) => (x < 20 ? 0 : 240));
    gaussianBlur(pixels, 3);
    const row = Array.from({ length: 40 }, (_, x) => red(pixels, x, 2));
    const steps = row.slice(1).map((value, x) => value - row[x]);
    expect(steps.every((step) => step >= 0)).toBe(true);
    expect(Math.max(...steps)).toBeLessThan(40);
    expect(row[0]).toBe(0);
    expect(row[39]).toBe(240);
  });

  it("blurs along both axes", () => {
    const pixels = image(9, 9, (x, y) => (x === 4 && y === 4 ? 255 : 0));
    gaussianBlur(pixels, 1);
    expect(red(pixels, 4, 2)).toBe(red(pixels, 2, 4));
    expect(red(pixels, 4, 2)).toBeGreaterThan(0);
  });

  it("leaves the image as it is for a blur under one pixel", () => {
    const pixels = image(4, 4, (x) => x * 50);
    const before = pixels.data.slice();
    gaussianBlur(pixels, 0.3);
    expect(pixels.data).toEqual(before);
  });
});
