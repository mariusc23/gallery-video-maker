import type { AspectRatioId } from "@/types";

export const ASPECT_OPTIONS: {
  label: string;
  shape: string;
  value: AspectRatioId;
}[] = [
  { label: "Landscape 16:9", shape: "h-2.5 w-4", value: "16:9" },
  { label: "Vertical 9:16", shape: "h-4 w-2.5", value: "9:16" },
  { label: "Square 1:1", shape: "h-3.5 w-3.5", value: "1:1" },
];

export function aspectLabel(aspectRatio: AspectRatioId): string {
  return (
    ASPECT_OPTIONS.find((option) => option.value === aspectRatio)?.label ??
    aspectRatio
  );
}
