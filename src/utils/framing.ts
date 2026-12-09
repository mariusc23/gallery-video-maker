import type { FaceBox, MotionFrame, ObjectFit, SlotCropConfig } from "@/types";

import { clampOffset } from "./cropUtils";

export interface Rect {
  height: number;
  width: number;
  x: number;
  y: number;
}

export interface Size {
  height: number;
  width: number;
}

export const MAX_MOTION_SCALE = 3;

export function canPan(
  objectFit: ObjectFit,
  framing: MotionFrame,
  image: Size,
  target: Size
): { x: boolean; y: boolean } {
  const viewport = viewportRect(objectFit, framing, image, target);
  return {
    x: image.width - viewport.width > 0.5,
    y: image.height - viewport.height > 0.5,
  };
}

export function clampScale(scale: number): number {
  return Math.min(MAX_MOTION_SCALE, Math.max(1, scale));
}

export function drawRects(
  viewport: Rect,
  image: Size,
  dest: Rect
): null | { dest: Rect; source: Rect } {
  const left = Math.max(0, viewport.x);
  const top = Math.max(0, viewport.y);
  const right = Math.min(image.width, viewport.x + viewport.width);
  const bottom = Math.min(image.height, viewport.y + viewport.height);
  if (right <= left || bottom <= top) return null;
  const scaleX = dest.width / viewport.width;
  const scaleY = dest.height / viewport.height;
  return {
    dest: {
      height: (bottom - top) * scaleY,
      width: (right - left) * scaleX,
      x: dest.x + (left - viewport.x) * scaleX,
      y: dest.y + (top - viewport.y) * scaleY,
    },
    source: { height: bottom - top, width: right - left, x: left, y: top },
  };
}

// The zoom changes geometrically, so each frame zooms by the same ratio and
// the speed looks even from start to end.
export function framingAt(crop: SlotCropConfig, progress: number): MotionFrame {
  if (!crop.motion) return stillFraming(crop);
  const { end, start } = crop.motion;
  const p = Math.min(1, Math.max(0, progress));
  const startScale = clampScale(start.scale);
  const endScale = clampScale(end.scale);
  return {
    offsetX: start.offsetX + (end.offsetX - start.offsetX) * p,
    offsetY: start.offsetY + (end.offsetY - start.offsetY) * p,
    scale: startScale * (endScale / startScale) ** p,
  };
}

export function imagePlacement(viewport: Rect, image: Size): Rect {
  return {
    height: image.height / viewport.height,
    width: image.width / viewport.width,
    x: -viewport.x / viewport.width,
    y: -viewport.y / viewport.height,
  };
}

export function imagePlacementStyle(
  viewport: Rect,
  image: Size
): React.CSSProperties {
  const placement = imagePlacement(viewport, image);
  return {
    height: `${placement.height * 100}%`,
    left: `${placement.x * 100}%`,
    maxHeight: "none",
    maxWidth: "none",
    objectFit: "fill",
    position: "absolute",
    top: `${placement.y * 100}%`,
    width: `${placement.width * 100}%`,
  };
}

// Motion runs at constant speed over the whole slide. An eased curve would
// stand still at both ends, which is where the cross dissolves are.
export function motionProgress(time: { frame: number; frames: number }) {
  if (time.frames <= 0) return 0;
  return Math.min(1, Math.max(0, time.frame / time.frames));
}

export function panFraming(
  objectFit: ObjectFit,
  framing: MotionFrame,
  image: Size,
  target: Size,
  delta: { x: number; y: number }
): MotionFrame {
  const viewport = viewportRect(objectFit, framing, image, target);
  const freeX = image.width - viewport.width;
  const freeY = image.height - viewport.height;
  return {
    ...framing,
    offsetX:
      freeX > 0
        ? clampOffset(framing.offsetX - (2 * delta.x * viewport.width) / freeX)
        : framing.offsetX,
    offsetY:
      freeY > 0
        ? clampOffset(framing.offsetY - (2 * delta.y * viewport.height) / freeY)
        : framing.offsetY,
  };
}

// The box is a share of the image and the result is a share of the viewport,
// so a box partly or fully outside the view goes past 0 or 1.
export function regionInView(box: FaceBox, image: Size, viewport: Rect): Rect {
  return {
    height: (box.height * image.height) / viewport.height,
    width: (box.width * image.width) / viewport.width,
    x: (box.x * image.width - viewport.x) / viewport.width,
    y: (box.y * image.height - viewport.y) / viewport.height,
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

export function slotViewport(
  crop: SlotCropConfig,
  progress: number,
  image: Size,
  target: Size
): Rect {
  return viewportRect(crop.objectFit, framingAt(crop, progress), image, target);
}

export function stillFraming(crop: SlotCropConfig): MotionFrame {
  return {
    offsetX: crop.offsetX,
    offsetY: crop.offsetY,
    scale: clampScale(crop.scale ?? 1),
  };
}

// The viewport is the part of the image, in image pixels, that fills the
// target. Scale 1 is the cover crop or the contain fit; offsets of -1 and +1
// put the viewport at the left or top and the right or bottom of its free range.
export function viewportRect(
  objectFit: ObjectFit,
  framing: MotionFrame,
  image: Size,
  target: Size
): Rect {
  const targetAspect = target.width / target.height;
  const imageIsWider = image.width / image.height > targetAspect;
  const fitsWidth = objectFit === "cover" ? !imageIsWider : imageIsWider;
  const baseWidth = fitsWidth ? image.width : image.height * targetAspect;
  const baseHeight = fitsWidth ? image.width / targetAspect : image.height;
  const scale = clampScale(framing.scale);
  const width = baseWidth / scale;
  const height = baseHeight / scale;
  return {
    height,
    width,
    x: placeOnAxis(image.width, width, framing.offsetX),
    y: placeOnAxis(image.height, height, framing.offsetY),
  };
}

function placeOnAxis(imageLength: number, length: number, offset: number) {
  const free = imageLength - length;
  return free / 2 + (clampOffset(offset) * Math.max(0, free)) / 2;
}
