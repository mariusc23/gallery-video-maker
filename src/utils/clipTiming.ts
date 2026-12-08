import type { Photo, Slide, SlotCropConfig } from "@/types";

import { COLLAGE_LAYOUTS } from "@/data/layouts";

export const BASE_FPS = 30;
export const MIN_TRIM_FRAMES = 15;
export const CLIP_SPEEDS = [0.25, 0.5, 1, 2, 4] as const;

export interface ClipRange {
  end: number;
  speed: number;
  start: number;
}

export type TrimPoint = "end" | "start";

export function clipFrameCount(photo: Photo): number {
  return Math.max(1, Math.floor((photo.video?.duration ?? 0) * BASE_FPS));
}

// The length of the trimmed clip on the timeline, in frames at 30fps. It
// rounds down, so that the clip does not play past the end of the trim.
export function clipLength(range: ClipRange): number {
  return Math.max(1, Math.floor((range.end - range.start) / range.speed));
}

export function clipPlayFrames(range: ClipRange, fps: number): number {
  return Math.ceil((clipLength(range) * fps) / BASE_FPS);
}

export function clipRange(photo: Photo, crop?: SlotCropConfig): ClipRange {
  const total = clipFrameCount(photo);
  const start = clamp(Math.round(crop?.trimStart ?? 0), 0, total - 1);
  const end = clamp(Math.round(crop?.trimEnd ?? total), start + 1, total);
  return { end, speed: clipSpeed(crop?.speed), start };
}

// The source time, from the start of the clip, that shows at a frame of the
// slide. After the last frame of the clip, the clip holds that frame.
export function clipSecondsAt(
  range: ClipRange,
  frameIndex: number,
  fps: number
): number {
  const lastFrame = clipLength(range) / BASE_FPS - 1 / fps;
  return (
    range.start / BASE_FPS +
    range.speed * Math.max(0, Math.min(frameIndex / fps, lastFrame))
  );
}

export function clipSlideDuration(
  slide: Slide,
  photos: Record<string, Photo>
): null | number {
  if (slide.blurred) return null;
  const layout = COLLAGE_LAYOUTS.find((l) => l.id === slide.layoutId);
  if (layout?.slots.length !== 1) return null;
  const photo = photos[slide.photoIds[0]];
  if (!isVideo(photo)) return null;
  return clipLength(clipRange(photo, slide.slotCrops?.[0]));
}

// A speed that is not a preset, for example from an edited project file,
// becomes the nearest preset.
export function clipSpeed(speed: unknown): number {
  if (typeof speed !== "number" || !Number.isFinite(speed) || speed <= 0) {
    return 1;
  }
  const distance = (preset: number) => Math.abs(Math.log(preset / speed));
  return CLIP_SPEEDS.reduce((best, preset) =>
    distance(preset) < distance(best) ? preset : best
  );
}

export function formatClipTime(frames: number): string {
  const tenths = Math.round((frames / BASE_FPS) * 10);
  const minutes = Math.floor(tenths / 600);
  const seconds = (tenths - minutes * 600) / 10;
  return `${minutes}:${seconds.toFixed(1).padStart(4, "0")}`;
}

export function isVideo(photo: null | Photo | undefined): photo is Photo & {
  video: NonNullable<Photo["video"]>;
} {
  return photo?.kind === "video" && photo.video !== undefined;
}

export function normalizeClipSpeeds(slides: Slide[]): Slide[] {
  let changed = false;
  const normalized = slides.map((slide) => {
    if (!slide.slotCrops?.some(hasNonCanonicalSpeed)) return slide;
    changed = true;
    return {
      ...slide,
      slotCrops: slide.slotCrops.map((crop) =>
        hasNonCanonicalSpeed(crop)
          ? { ...crop, speed: storedSpeed(clipSpeed(crop.speed)) }
          : crop
      ),
    };
  });
  return changed ? normalized : slides;
}

export function normalizeSlides(
  slides: Slide[],
  photos: Record<string, Photo>
): Slide[] {
  let changed = false;
  const normalized = slides.map((slide) => {
    const duration = clipSlideDuration(slide, photos);
    if (duration === null || duration === slide.duration) return slide;
    changed = true;
    return { ...slide, duration };
  });
  return changed ? normalized : slides;
}

export function storedSpeed(speed: number): number | undefined {
  return speed === 1 ? undefined : speed;
}

// The slide starts on the first frame of the trim. It shows the last frame of
// the trim at its own last frame, or earlier when the slide is shorter.
export function trimPointOffset(
  slide: Pick<Slide, "duration" | "slotCrops">,
  slotIndex: number,
  photo: Photo,
  point: TrimPoint
): number {
  if (point === "start") return 0;
  const range = clipRange(photo, slide.slotCrops?.[slotIndex]);
  return Math.max(0, Math.min(clipLength(range), slide.duration) - 1);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function hasNonCanonicalSpeed(crop: SlotCropConfig | undefined): boolean {
  return (
    crop?.speed !== undefined &&
    crop.speed !== storedSpeed(clipSpeed(crop.speed))
  );
}
