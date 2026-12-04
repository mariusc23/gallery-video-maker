import { describe, expect, it } from "vitest";

import {
  differenceHash,
  type GrayImage,
  hammingDistance,
  laplacianVariance,
  resizeGray,
  rgbaToGray,
} from "./imageAnalysis";

function scene(
  width: number,
  height: number,
  shape: (u: number, v: number) => number
): GrayImage {
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data[y * width + x] = shape(x / width, y / height);
    }
  }
  return { data, height, width };
}

const beach = (u: number, v: number) =>
  v < 0.4
    ? 200 - v * 100
    : u > 0.6 && v < 0.7
      ? 40
      : 120 + 60 * Math.sin(u * 9);
const forest = (u: number, v: number) =>
  128 + 90 * Math.sin(u * 25 + v * 3) * Math.cos(v * 17);
const tiles = (u: number, v: number) =>
  (Math.floor(u * 24) + Math.floor(v * 16)) % 2 === 0 ? 220 : 30;

function blur(image: GrayImage): GrayImage {
  const { data, height, width } = image;
  const out = new Float32Array(data.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let total = 0;
      let count = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const sx = x + dx;
          const sy = y + dy;
          if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
          total += data[sy * width + sx];
          count++;
        }
      }
      out[y * width + x] = total / count;
    }
  }
  return { data: out, height, width };
}

describe("differenceHash", () => {
  it("is 64 bits written as 16 hex digits", () => {
    expect(differenceHash(scene(90, 80, beach))).toMatch(/^[0-9a-f]{16}$/);
  });

  it("does not change when the photo is brighter or smaller", () => {
    const original = differenceHash(scene(300, 200, beach));
    const brighter = scene(300, 200, (u, v) => beach(u, v) * 1.2 + 10);
    const smaller = scene(150, 100, beach);
    expect(hammingDistance(original, differenceHash(brighter))).toBe(0);
    expect(
      hammingDistance(original, differenceHash(smaller))
    ).toBeLessThanOrEqual(2);
  });

  it("is far apart for different scenes", () => {
    expect(
      hammingDistance(
        differenceHash(scene(300, 200, beach)),
        differenceHash(scene(300, 200, forest))
      )
    ).toBeGreaterThan(20);
  });
});

describe("hammingDistance", () => {
  it("counts the different bits", () => {
    expect(hammingDistance("0000000000000000", "ffffffffffffffff")).toBe(64);
    expect(hammingDistance("00000000000000f0", "0000000000000010")).toBe(3);
  });
});

describe("laplacianVariance", () => {
  it("is lower for a blurred copy of the same scene", () => {
    const sharp = scene(120, 80, tiles);
    expect(laplacianVariance(blur(sharp))).toBeLessThan(
      laplacianVariance(sharp) / 2
    );
  });

  it("is zero for a flat image", () => {
    expect(laplacianVariance(scene(10, 10, () => 90))).toBe(0);
  });
});

describe("resizeGray", () => {
  it("averages the covered source pixels", () => {
    const image = {
      data: Float32Array.from([0, 100, 50, 150]),
      height: 1,
      width: 4,
    };
    expect(Array.from(resizeGray(image, 2, 1).data)).toEqual([50, 100]);
  });
});

describe("rgbaToGray", () => {
  it("weights green more than red and blue", () => {
    const gray = rgbaToGray([255, 0, 0, 255, 0, 255, 0, 255], 2, 1);
    expect(gray.data[1]).toBeGreaterThan(gray.data[0]);
  });
});
