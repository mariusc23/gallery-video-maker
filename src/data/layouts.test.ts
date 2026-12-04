import { describe, expect, it } from "vitest";

import type { AspectRatioId } from "@/types";

import { slotAspectRatio } from "@/utils/cropUtils";

import { COLLAGE_LAYOUTS, frameAspect, layoutsForAspect } from "./layouts";

const ASPECTS: AspectRatioId[] = ["16:9", "9:16", "1:1"];

describe("layoutsForAspect", () => {
  it("offers a single photo layout for every frame", () => {
    for (const aspect of ASPECTS) {
      expect(layoutsForAspect(aspect).map((layout) => layout.id)).toContain(
        "single"
      );
    }
  });

  it("leaves out column layouts for vertical frames", () => {
    const ids = layoutsForAspect("9:16").map((layout) => layout.id);
    expect(ids).not.toContain("split-horizontal");
    expect(ids).not.toContain("grid-4-horizontal");
    expect(ids).toContain("split-vertical");
    expect(ids).toContain("stack-3");
  });

  it("leaves out stacked layouts for wide frames", () => {
    const ids = layoutsForAspect("16:9").map((layout) => layout.id);
    expect(ids).not.toContain("stack-3");
    expect(ids).toContain("split-horizontal");
  });

  it("only offers layouts whose slots are not too thin for the frame", () => {
    for (const aspect of ASPECTS) {
      for (const layout of layoutsForAspect(aspect)) {
        for (const slot of layout.slots) {
          const ratio = slotAspectRatio(slot, frameAspect(aspect));
          expect(ratio, `${layout.id} in ${aspect}`).toBeGreaterThanOrEqual(
            0.4
          );
          expect(ratio, `${layout.id} in ${aspect}`).toBeLessThanOrEqual(2.5);
        }
      }
    }
  });
});

describe("COLLAGE_LAYOUTS", () => {
  it("fills the whole frame with each photo layout", () => {
    for (const layout of COLLAGE_LAYOUTS.filter((l) => l.photoCount > 0)) {
      const area = layout.slots.reduce(
        (sum, slot) => sum + slot.width * slot.height,
        0
      );
      expect(area, layout.id).toBeCloseTo(10_000, -1);
      expect(layout.slots).toHaveLength(layout.photoCount);
    }
  });

  it("has unique ids", () => {
    const ids = COLLAGE_LAYOUTS.map((layout) => layout.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
