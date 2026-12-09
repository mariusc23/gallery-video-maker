import type { Backdrop, SlotCropConfig } from "@/types";

import type { SlotBox } from "./slotBoxes";

import { gaussianBlur } from "./boxBlur";
import {
  type Canvas,
  type Context2D,
  context2d,
  type CreateCanvas,
  createDomCanvas,
} from "./canvas";
import { type Size, viewportRect } from "./framing";

export type BackdropSource = CanvasImageSource & Size;

const BACKDROP_DIM = "rgba(0, 0, 0, 0.3)";
// The photo is blurred at a small size, so that the blur costs little. The
// blur must be wide enough that the scale-up shows no pixel blocks.
const DOWNSCALE = 8;
const BLUR_SHARE = 1 / 60;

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
export function renderBackdrop<C extends Canvas = HTMLCanvasElement>(
  source: BackdropSource,
  size: Size,
  createCanvas = createDomCanvas as CreateCanvas<C>
): C {
  const width = Math.max(1, Math.round(size.width));
  const height = Math.max(1, Math.round(size.height));
  const small = createCanvas(
    Math.max(1, Math.round(width / DOWNSCALE)),
    Math.max(1, Math.round(height / DOWNSCALE))
  );
  const view = viewportRect(
    "cover",
    { offsetX: 0, offsetY: 0, scale: 1 },
    source,
    size
  );
  const smallCtx = context2d(small);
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
  const pixels = smallCtx.getImageData(0, 0, small.width, small.height);
  gaussianBlur(pixels, (Math.max(width, height) * BLUR_SHARE) / DOWNSCALE);
  smallCtx.putImageData(pixels, 0, 0);

  const canvas = createCanvas(width, height);
  const ctx = context2d(canvas);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, width, height);
  ctx.fillStyle = BACKDROP_DIM;
  ctx.fillRect(0, 0, width, height);
  return canvas;
}
