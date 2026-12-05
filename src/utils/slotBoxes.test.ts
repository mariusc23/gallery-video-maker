import { describe, expect, it } from "vitest";

import { COLLAGE_LAYOUTS } from "@/data/layouts";

import { slotBoxes } from "./slotBoxes";

const layout = (id: string) => COLLAGE_LAYOUTS.find((l) => l.id === id)!;
const frame = { height: 1000, width: 2000 };

describe("slotBoxes", () => {
  it("fills the slots edge to edge without a gap", () => {
    const boxes = slotBoxes(layout("split-horizontal"), frame, {
      collageGap: 0,
      cornerRadius: 0,
    });
    expect(boxes.map((box) => box.rect)).toEqual([
      { height: 1000, width: 1000, x: 0, y: 0 },
      { height: 1000, width: 1000, x: 1000, y: 0 },
    ]);
  });

  it("puts the same gap between slots and at the frame edge", () => {
    const [left, right] = slotBoxes(layout("split-horizontal"), frame, {
      collageGap: 0.02,
      cornerRadius: 0,
    });
    expect(left.rect).toEqual({ height: 960, width: 970, x: 20, y: 20 });
    expect(right.rect.x - (left.rect.x + left.rect.width)).toBeCloseTo(20);
    expect(frame.width - (right.rect.x + right.rect.width)).toBeCloseTo(20);
  });

  it("treats rounded thirds as touching the frame edge", () => {
    const boxes = slotBoxes(layout("side-by-side-large-left"), frame, {
      collageGap: 0.02,
      cornerRadius: 0,
    });
    const right = boxes[1].rect;
    expect(frame.width - (right.x + right.width)).toBeCloseTo(20);
  });

  it("rounds corners by a share of the short side, at most half the slot", () => {
    const [box] = slotBoxes(layout("single"), frame, {
      collageGap: 0,
      cornerRadius: 0.05,
    });
    expect(box.radius).toBe(50);
    const [tiny] = slotBoxes(
      layout("single"),
      { height: 40, width: 40 },
      {
        collageGap: 0,
        cornerRadius: 0.1,
      }
    );
    expect(tiny.radius).toBe(4);
  });
});
