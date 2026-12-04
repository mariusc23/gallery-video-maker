import type { Slide, SlideCaption } from "@/types";

import { TITLE_LAYOUT_ID } from "@/data/layouts";

import { generateId } from "./photoUtils";

export const DEFAULT_TITLE_CAPTION: SlideCaption = {
  position: "center",
  text: "Title",
};

export function makeTitleSlide(
  caption: Partial<SlideCaption> = {},
  overrides: Partial<Omit<Slide, "layoutId" | "photoIds">> = {}
): Slide {
  return {
    duration: 90,
    id: generateId(),
    transition: { duration: 15, type: "fade" },
    ...overrides,
    caption: { ...DEFAULT_TITLE_CAPTION, ...caption },
    layoutId: TITLE_LAYOUT_ID,
    photoIds: [],
  };
}
