import { useEffect, useSyncExternalStore } from "react";

import type { Photo, ProjectSettings, Slide, SlotCropConfig } from "@/types";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { getSlotCropConfig } from "@/utils/cropUtils";
import { type Rect, type Size, slotViewport } from "@/utils/framing";
import { slotBoxes } from "@/utils/slotBoxes";

import type {
  PreviewImageReply,
  PreviewImageRequest,
} from "./previewImage.worker";

const MAX_CACHED = 48;
const SIZE_STEP = 128;
const MAX_PIXEL_SHARE = 0.5;
const SHRINKABLE_FILE = /\.(heic|heif|jpe?g)$/i;
const SHRINKABLE_TYPES = new Set(["image/heic", "image/heif", "image/jpeg"]);

const results = new Map<string, null | string>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
const replies = new Map<number, (reply: PreviewImageReply) => void>();
let worker: null | Worker = null;
let nextRequestId = 0;

export function prefetchSlideImages(
  slide: Slide,
  photos: Record<string, Photo>,
  look: ProjectSettings,
  frame: Size
): void {
  const layout = COLLAGE_LAYOUTS.find((l) => l.id === slide.layoutId);
  if (!layout) return;
  const boxes = slotBoxes(layout, frame, look);
  slide.photoIds.forEach((photoId, slot) => {
    const photo = photos[photoId];
    if (!photo || !boxes[slot]) return;
    const crop = getSlotCropConfig(slide.slotCrops, slot);
    const size = previewImageSize(
      photo,
      slotImageScale(crop, photo, boxes[slot].rect)
    );
    if (size) requestPreviewImage(photo, size);
  });
}

// A smaller copy pays off only for a large photo of a type with no
// transparency. Sizes go up in steps, so slots of about the same size share
// one copy.
export function previewImageSize(photo: Photo, scale: number): null | Size {
  if (photo.kind !== "image" || !isShrinkable(photo.file)) return null;
  const width = Math.min(
    photo.width,
    Math.ceil((photo.width * scale) / SIZE_STEP) * SIZE_STEP
  );
  if ((width / photo.width) ** 2 > MAX_PIXEL_SHARE) return null;
  return {
    height: Math.max(1, Math.round((photo.height * width) / photo.width)),
    width,
  };
}

// Frame pixels per image pixel. Motion changes the scale monotonically, so
// the larger of the two ends is the most the slot ever needs.
export function slotImageScale(
  crop: SlotCropConfig,
  photo: Size,
  rect: Rect
): number {
  return Math.max(
    rect.width / slotViewport(crop, 0, photo, rect).width,
    rect.width / slotViewport(crop, 1, photo, rect).width
  );
}

export function usePreviewImageUrl(photo: Photo, scale: number): string {
  const size = previewImageSize(photo, scale);
  const width = size?.width ?? 0;
  const height = size?.height ?? 0;
  const key = size ? cacheKey(photo, size) : null;
  const url = useSyncExternalStore(subscribe, () =>
    key ? results.get(key) : undefined
  );
  useEffect(() => {
    if (width > 0) requestPreviewImage(photo, { height, width });
  }, [height, photo, width]);
  return url ?? photo.url;
}

function cacheKey(photo: Photo, size: Size): string {
  return `${photo.url}@${size.width}x${size.height}`;
}

function isShrinkable(file: File): boolean {
  return SHRINKABLE_TYPES.has(file.type) || SHRINKABLE_FILE.test(file.name);
}

function previewWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./previewImage.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (event: MessageEvent<PreviewImageReply>) => {
      replies.get(event.data.id)?.(event.data);
      replies.delete(event.data.id);
    };
  }
  return worker;
}

function requestPreviewImage(photo: Photo, size: Size): void {
  const key = cacheKey(photo, size);
  if (results.has(key)) {
    const url = results.get(key) ?? null;
    results.delete(key);
    results.set(key, url);
    return;
  }
  if (pending.has(key)) return;
  pending.add(key);
  const id = nextRequestId++;
  replies.set(id, (reply) => {
    pending.delete(key);
    if ("error" in reply) {
      console.warn(`No preview copy of ${photo.file.name}`, reply.error);
    }
    store(key, "blob" in reply ? URL.createObjectURL(reply.blob) : null);
  });
  try {
    previewWorker().postMessage({
      file: photo.file,
      height: size.height,
      id,
      width: size.width,
    } satisfies PreviewImageRequest);
  } catch (error) {
    replies.delete(id);
    pending.delete(key);
    console.warn("Preview copies are not available", error);
    store(key, null);
  }
}

function store(key: string, url: null | string): void {
  results.set(key, url);
  for (const [oldKey, oldUrl] of results) {
    if (results.size <= MAX_CACHED) break;
    results.delete(oldKey);
    if (oldUrl) URL.revokeObjectURL(oldUrl);
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
