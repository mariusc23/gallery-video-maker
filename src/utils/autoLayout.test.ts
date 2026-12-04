import { describe, expect, it } from "vitest";

import { makePhoto, makeVideo } from "@/test/fixtures";

import { planAutoLayout } from "./autoLayout";

const photos = {
  l1: makePhoto("l1", 1.5),
  l2: makePhoto("l2", 1.5),
  l3: makePhoto("l3", 1.5),
  p1: makePhoto("p1", 0.75),
  p2: makePhoto("p2", 0.75),
  v: makeVideo("v", 5),
};

function plan(ids: string[], aspect: "1:1" | "9:16" | "16:9") {
  return planAutoLayout(ids, photos, aspect).map(
    (slide) => `${slide.layoutId}:${slide.photoIds.join(",")}`
  );
}

describe("planAutoLayout", () => {
  it("gives landscape photos their own slide and pairs portraits in 16:9", () => {
    expect(plan(["l1", "p1", "p2", "p1", "l2", "v"], "16:9")).toEqual([
      "single:l1",
      "split-horizontal:p1,p2",
      "side-by-side-large-right:p1,l2",
      "single:v",
    ]);
  });

  it("gives portrait photos their own slide and stacks landscapes in 9:16", () => {
    expect(plan(["p1", "l1", "l2", "l3", "p2", "l1", "v"], "9:16")).toEqual([
      "single:p1",
      "split-vertical:l1,l2",
      "split-vertical-large-bottom:l3,p2",
      "single:l1",
      "single:v",
    ]);
  });

  it("pairs photos of the same orientation in 1:1", () => {
    expect(plan(["p1", "p2", "l1", "l2", "l3", "p1"], "1:1")).toEqual([
      "split-horizontal:p1,p2",
      "split-vertical:l1,l2",
      "single:l3",
      "single:p1",
    ]);
  });

  it("never pairs a video", () => {
    expect(plan(["l1", "v", "l2"], "9:16")).toEqual([
      "single:l1",
      "single:v",
      "single:l2",
    ]);
  });
});
