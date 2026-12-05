import type { TransitionType } from "@/types";

export const TRANSITION_TYPES: { label: string; value: TransitionType }[] = [
  { label: "Cut", value: "none" },
  { label: "Fade", value: "fade" },
  { label: "Slide", value: "slide" },
  { label: "Zoom", value: "zoom" },
  { label: "Rotate", value: "rotate" },
  { label: "Blur", value: "blur" },
  { label: "Ken Burns", value: "kenBurns" },
];
