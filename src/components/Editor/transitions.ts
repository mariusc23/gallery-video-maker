import type { TransitionType } from "@/types";

export const TRANSITION_TYPES: { label: string; value: TransitionType }[] = [
  { label: "Cut", value: "none" },
  { label: "Fade", value: "fade" },
  { label: "Slide", value: "slide" },
  { label: "Zoom", value: "zoom" },
  { label: "Rotate", value: "rotate" },
  { label: "Blur", value: "blur" },
  // Saved projects and autosaves keep the value "kenBurns". Do not change
  // the value, because these projects must continue to open.
  { label: "Gentle zoom", value: "kenBurns" },
];

export function transitionLabel(type: TransitionType): string {
  return (
    TRANSITION_TYPES.find((option) => option.value === type)?.label ?? type
  );
}
