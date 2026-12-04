import type { AspectRatioId, Photo } from "@/types";

import { isVideo } from "./clipTiming";

export interface PlannedSlide {
  layoutId: string;
  photoIds: string[];
}

type Orientation = "landscape" | "portrait" | "video";

const PAIR_LAYOUTS: Record<
  AspectRatioId,
  (first: Orientation, second: Orientation) => null | string
> = {
  "1:1": (first, second) => {
    if (first === "portrait" && second === "portrait") {
      return "split-horizontal";
    }
    if (first === "landscape" && second === "landscape") {
      return "split-vertical";
    }
    return null;
  },
  "9:16": (first, second) => {
    if (first !== "landscape") return null;
    if (second === "landscape") return "split-vertical";
    if (second === "portrait") return "split-vertical-large-bottom";
    return null;
  },
  "16:9": (first, second) => {
    if (first !== "portrait") return null;
    if (second === "portrait") return "split-horizontal";
    if (second === "landscape") return "side-by-side-large-right";
    return null;
  },
};

export function planAutoLayout(
  photoIds: string[],
  photos: Record<string, Photo>,
  aspectRatio: AspectRatioId
): PlannedSlide[] {
  const orientation = (photoId: string): Orientation => {
    const photo = photos[photoId];
    if (isVideo(photo)) return "video";
    return !photo || photo.aspectRatio >= 1 ? "landscape" : "portrait";
  };
  const pairLayout = PAIR_LAYOUTS[aspectRatio];

  const planned: PlannedSlide[] = [];
  let i = 0;
  while (i < photoIds.length) {
    const current = photoIds[i];
    const next = photoIds[i + 1];
    const layoutId =
      next === undefined
        ? null
        : pairLayout(orientation(current), orientation(next));
    if (layoutId) {
      planned.push({ layoutId, photoIds: [current, next] });
      i += 2;
    } else {
      planned.push({ layoutId: "single", photoIds: [current] });
      i++;
    }
  }
  return planned;
}
