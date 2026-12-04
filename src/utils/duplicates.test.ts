import { describe, expect, it } from "vitest";

import type { Photo } from "@/types";

import { makePhoto, makeVideo } from "@/test/fixtures";

import { bestShot, findDuplicateGroups } from "./duplicates";

const BASE_HASH = "f0f0f0f0f0f0f0f0";

function hashed(id: string, hash: string, extra: Partial<Photo> = {}): Photo {
  return { ...makePhoto(id), hash, ...extra };
}

// Flips `bits` bits of the hash, starting at bit `from`.
function nearHash(bits: number, from = 0): string {
  const mask = ((1n << BigInt(bits)) - 1n) << BigInt(from);
  return (BigInt(`0x${BASE_HASH}`) ^ mask).toString(16).padStart(16, "0");
}

describe("findDuplicateGroups", () => {
  it("groups photos whose hashes are a few bits apart", () => {
    const photos = [
      hashed("a", BASE_HASH),
      hashed("b", nearHash(3)),
      hashed("c", "0f0f0f0f0f0f0f0f"),
    ];
    expect(findDuplicateGroups(photos).map((g) => g.photoIds)).toEqual([
      ["a", "b"],
    ]);
  });

  it("links a chain of similar photos into one group", () => {
    const photos = [
      hashed("a", nearHash(0)),
      hashed("b", nearHash(6)),
      hashed("c", nearHash(12)),
    ];
    expect(findDuplicateGroups(photos).map((g) => g.photoIds)).toEqual([
      ["a", "b", "c"],
    ]);
  });

  it("accepts a larger difference for shots seconds apart", () => {
    const photos = [
      hashed("a", BASE_HASH, { takenAt: 1_000_000 }),
      hashed("b", nearHash(12), { takenAt: 1_002_000 }),
      hashed("c", BASE_HASH, { takenAt: 5_000_000 }),
      hashed("d", nearHash(12, 40), { takenAt: 9_000_000 }),
    ];
    expect(findDuplicateGroups(photos).map((g) => g.photoIds)).toEqual([
      ["a", "b", "c"],
    ]);
  });

  it("does not match photos with a different shape or kind", () => {
    const photos = [
      hashed("wide", BASE_HASH),
      { ...makePhoto("tall", 0.66), hash: BASE_HASH },
      { ...makeVideo("clip", 3), hash: BASE_HASH },
    ];
    expect(findDuplicateGroups(photos)).toEqual([]);
  });

  it("skips photos that were not analyzed", () => {
    expect(findDuplicateGroups([makePhoto("a"), makePhoto("b")])).toEqual([]);
  });

  it("suggests the sharpest photo to keep", () => {
    const photos = [
      hashed("blurry", BASE_HASH, { sharpness: 20 }),
      hashed("sharp", nearHash(2), { sharpness: 300 }),
    ];
    expect(findDuplicateGroups(photos)[0].keepId).toBe("sharp");
  });
});

describe("bestShot", () => {
  it("prefers the larger photo when sharpness is equal", () => {
    const small = { ...makePhoto("small"), height: 500, width: 750 };
    const large = makePhoto("large");
    expect(bestShot([small, large]).id).toBe("large");
  });
});
