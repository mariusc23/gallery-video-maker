import type { Backdrop, SlotCropConfig } from "@/types";

import type { SlotBox } from "./slotBoxes";

import { type Size, viewportRect } from "./framing";

export type BackdropSource = CanvasImageSource & Size;

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const BACKDROP_DIM = "rgba(0, 0, 0, 0.3)";
// The photo is drawn small and then scaled up, so that the blur costs little
// and still looks soft where the canvas has no blur filter.
const DOWNSCALE = 12;

export function clipToBox(ctx: Context2D, box: SlotBox): void {
  const { height, width, x, y } = box.rect;
  ctx.beginPath();
  if (box.radius > 0) {
    ctx.roundRect(x, y, width, height, box.radius);
  } else {
    ctx.rect(x, y, width, height);
  }
  ctx.clip();
}

export function needsBackdrop(
  backdrop: Backdrop,
  crop: Pick<SlotCropConfig, "objectFit">
): boolean {
  return backdrop === "blur" && crop.objectFit === "contain";
}

// A blurred and darkened cover crop of the photo, at the size of the slot.
export function renderBackdrop(
  source: BackdropSource,
  size: Size
): HTMLCanvasElement {
  const width = Math.max(1, Math.round(size.width));
  const height = Math.max(1, Math.round(size.height));
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(width / DOWNSCALE));
  small.height = Math.max(1, Math.round(height / DOWNSCALE));
  const view = viewportRect(
    "cover",
    { offsetX: 0, offsetY: 0, scale: 1 },
    source,
    size
  );
  const smallCtx = small.getContext("2d")!;
  smallCtx.imageSmoothingQuality = "high";
  smallCtx.drawImage(
    source,
    view.x,
    view.y,
    view.width,
    view.height,
    0,
    0,
    small.width,
    small.height
  );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const blur = Math.max(width, height) / 60;
  ctx.imageSmoothingQuality = "high";
  ctx.filter = `blur(${blur}px)`;
  ctx.drawImage(
    small,
    -2 * blur,
    -2 * blur,
    width + 4 * blur,
    height + 4 * blur
  );
  ctx.filter = "none";
  ctx.fillStyle = BACKDROP_DIM;
  ctx.fillRect(0, 0, width, height);
  return canvas;
}
