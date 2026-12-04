import { describe, expect, it } from "vitest";

import { makePhoto } from "@/test/fixtures";

import { missingMetadata, needsAnalysis } from "./photoMetadata";

describe("missingMetadata", () => {
  it("keeps what the photo already has", () => {
    const photo = { ...makePhoto("p"), takenAt: 1000 };
    expect(
      missingMetadata(photo, { hash: "0123456789abcdef", takenAt: 2000 })
    ).toEqual({ hash: "0123456789abcdef" });
  });
});

describe("needsAnalysis", () => {
  it("is true for photos from older projects", () => {
    expect(needsAnalysis(makePhoto("p"))).toBe(true);
  });

  it("is false once faces and hash are known, even without faces", () => {
    expect(
      needsAnalysis({ ...makePhoto("p"), faces: [], hash: "0123456789abcdef" })
    ).toBe(false);
  });
});
