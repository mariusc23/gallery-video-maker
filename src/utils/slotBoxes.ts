import type { CollageLayout, LayoutSlot, ProjectSettings } from "@/types";

import type { Rect, Size } from "./framing";

export interface SlotBox {
  radius: number; // px
  rect: Rect; // px
}

// The frame that slots sit in: its width over its height, and the spacing.
export interface SlotFrame {
  aspect: number;
  look: SlotLook;
}

export type SlotLook = Pick<ProjectSettings, "collageGap" | "cornerRadius">;

export const PLAIN_SLOTS: SlotLook = { collageGap: 0, cornerRadius: 0 };

// Layout edges are rounded percentages such as 33.33 + 66.67.
const EDGE_TOLERANCE = 0.05;

// Each slot shrinks by half the gap on the sides it shares with another slot
// and by the full gap on the sides at the frame edge. So every photo has the
// same space around it, between photos and at the frame edge.
export function slotBox(
  slot: LayoutSlot,
  frame: Size,
  look: SlotLook
): SlotBox {
  const shortSide = Math.min(frame.width, frame.height);
  const gap = look.collageGap * shortSide;
  const inset = (atEdge: boolean) => (atEdge ? gap : gap / 2);
  const left = inset(slot.x <= EDGE_TOLERANCE);
  const top = inset(slot.y <= EDGE_TOLERANCE);
  const right = inset(slot.x + slot.width >= 100 - EDGE_TOLERANCE);
  const bottom = inset(slot.y + slot.height >= 100 - EDGE_TOLERANCE);
  const x = (slot.x / 100) * frame.width + left;
  const y = (slot.y / 100) * frame.height + top;
  const width = Math.max(1, (slot.width / 100) * frame.width - left - right);
  const height = Math.max(1, (slot.height / 100) * frame.height - top - bottom);
  return {
    radius: Math.min(look.cornerRadius * shortSide, width / 2, height / 2),
    rect: { height, width, x, y },
  };
}

export function slotBoxes(
  layout: CollageLayout,
  frame: Size,
  look: SlotLook
): SlotBox[] {
  return layout.slots.map((slot) => slotBox(slot, frame, look));
}
