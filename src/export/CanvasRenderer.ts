import type {
  CollageLayout,
  Photo,
  ProjectSettings,
  Slide,
  SlotCropConfig,
} from "@/types";

import { DEFAULT_PROJECT_SETTINGS, DEFAULT_SLOT_CROP } from "@/types";
import { type Canvas, type Context2D, context2d } from "@/utils/canvas";
import { clipToBox, needsBackdrop, renderBackdrop } from "@/utils/drawBackdrop";
import {
  drawSlideCaption,
  slideBackground,
  type SlideLook,
} from "@/utils/drawCaption";
import {
  drawRects,
  motionProgress,
  type Rect,
  slotImageScale,
  slotViewport,
} from "@/utils/framing";
import { slotBoxes, type SlotLook } from "@/utils/slotBoxes";

import {
  domSurface,
  type PhotoImage,
  type RenderSurface,
} from "./renderSurface";

export type FrameSource = Canvas | PhotoImage;

// Width is the width of the image, or infinite when it is the original, which
// is as sharp as the photo can be.
interface HeldImage {
  image: FrameSource;
  width: number;
}

const MAX_COPY_PIXEL_SHARE = 0.5;

export type RenderLook = Pick<ProjectSettings, "backdrop"> &
  SlideLook &
  SlotLook;

// Position inside a slide, in output frames.
export interface SlideTime {
  frame: number;
  frames: number;
}

export class CanvasRenderer {
  get backgroundColor(): string {
    return this.look.backgroundColor;
  }
  private backdrops: Map<string, Canvas> = new Map();
  private canvas: Canvas;
  private ctx: Context2D;
  private height: number;
  private imageCache: Map<string, HeldImage> = new Map();
  private look: RenderLook;
  private scratch: Canvas | null = null;
  private slotSources: Map<string, FrameSource> = new Map();
  private surface: RenderSurface;

  private width: number;

  constructor(
    width: number,
    height: number,
    look: RenderLook = DEFAULT_PROJECT_SETTINGS,
    surface: RenderSurface = domSurface
  ) {
    this.look = look;
    this.surface = surface;
    this.canvas = surface.createCanvas(width, height);
    this.ctx = context2d(this.canvas);
    this.width = width;
    this.height = height;
  }

  clear(): void {
    this.ctx.fillStyle = "#000000";
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  getCanvas(): Canvas {
    return this.canvas;
  }

  getContext(): Context2D {
    return this.ctx;
  }

  getHeight(): number {
    return this.height;
  }

  getWidth(): number {
    return this.width;
  }

  // A decoded photo uses width × height × 4 bytes, so a project with
  // thousands of photos cannot keep all of them. The renderer drops the photos
  // of other slides before it decodes, so that it holds at most the photos of
  // the slides in one transition, each at the size of its largest slot.
  async holdImagesFor(
    slides: Slide[],
    photos: Record<string, Photo>,
    layouts: CollageLayout[]
  ): Promise<void> {
    const widths = this.neededWidths(slides, photos, layouts);
    for (const [id, held] of this.imageCache) {
      const needed = widths.get(id);
      if (needed !== undefined && needed <= held.width) continue;
      if ("close" in held.image) held.image.close();
      this.imageCache.delete(id);
    }
    // One at a time, so that only one photo is in memory at its full size.
    for (const [id, width] of widths) {
      if (this.imageCache.has(id)) continue;
      this.imageCache.set(id, await this.loadAtWidth(photos[id], width));
    }
  }

  releaseSlide(slideId: string): void {
    for (const cache of [this.slotSources, this.backdrops]) {
      for (const key of [...cache.keys()]) {
        if (key.startsWith(`${slideId}:`)) cache.delete(key);
      }
    }
  }

  renderSlide(
    slide: Slide,
    _photos: Record<string, Photo>,
    layouts: CollageLayout[],
    time: SlideTime
  ): void {
    this.drawSlide(this.ctx, slide, layouts, time);
  }

  renderSlideToCanvas(
    slide: Slide,
    layouts: CollageLayout[],
    time: SlideTime
  ): Canvas {
    const tempCanvas = this.surface.createCanvas(this.width, this.height);
    this.drawSlide(context2d(tempCanvas), slide, layouts, time);
    return tempCanvas;
  }

  setSlotSource(slideId: string, slotIndex: number, source: FrameSource) {
    this.slotSources.set(`${slideId}:${slotIndex}`, source);
  }

  // Zooms the finished frame about its center, for the pulse on the beat.
  zoomFrame(scale: number): void {
    if (scale <= 1.0001) return;
    this.scratch ??= this.surface.createCanvas(this.width, this.height);
    context2d(this.scratch).drawImage(this.canvas, 0, 0);
    this.ctx.drawImage(
      this.scratch,
      (-(scale - 1) * this.width) / 2,
      (-(scale - 1) * this.height) / 2,
      this.width * scale,
      this.height * scale
    );
  }

  private backdropFor(slotKey: string, image: FrameSource, rect: Rect): Canvas {
    const key = `${slotKey}:${Math.round(rect.width)}x${Math.round(rect.height)}`;
    let backdrop = this.backdrops.get(key);
    if (!backdrop) {
      backdrop = renderBackdrop(image, rect, this.surface.createCanvas);
      this.backdrops.set(key, backdrop);
    }
    return backdrop;
  }

  private drawSlide(
    ctx: Context2D,
    slide: Slide,
    layouts: CollageLayout[],
    time: SlideTime
  ): void {
    ctx.fillStyle = slideBackground(slide, this.look);
    ctx.fillRect(0, 0, this.width, this.height);

    const layout = layouts.find((l) => l.id === slide.layoutId);
    if (!layout) return;

    const boxes = slotBoxes(
      layout,
      { height: this.height, width: this.width },
      this.look
    );
    const progress = motionProgress(time);
    boxes.forEach((box, idx) => {
      const photoId = slide.photoIds[idx];
      if (!photoId) return;

      const image = this.imageCache.get(photoId)?.image;
      const source = this.slotSources.get(`${slide.id}:${idx}`) ?? image;
      if (!source) return;

      const crop = slide.slotCrops?.[idx] ?? DEFAULT_SLOT_CROP;
      ctx.save();
      clipToBox(ctx, box);
      if (image && (slide.blurred || needsBackdrop(this.look.backdrop, crop))) {
        const { height, width, x, y } = box.rect;
        ctx.drawImage(
          this.backdropFor(`${slide.id}:${idx}`, image, box.rect),
          x,
          y,
          width,
          height
        );
      }
      if (!slide.blurred) drawWithCrop(ctx, source, box.rect, crop, progress);
      ctx.restore();
    });

    drawSlideCaption(
      ctx,
      slide,
      this.look,
      { height: this.height, width: this.width },
      time
    );
  }

  // The copy is made only when it saves at least half of the pixels, because
  // each copy draws the photo twice and softens it a little.
  private async loadAtWidth(photo: Photo, width: number): Promise<HeldImage> {
    const image = await this.surface.loadImage(photo);
    const scale = width / image.width;
    if (!(scale * scale <= MAX_COPY_PIXEL_SHARE)) {
      return { image, width: Number.POSITIVE_INFINITY };
    }
    const copy = this.surface.createCanvas(
      Math.max(1, Math.ceil(width)),
      Math.max(1, Math.round(image.height * scale))
    );
    const ctx = context2d(copy);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, copy.width, copy.height);
    if ("close" in image) image.close();
    return {
      image:
        "transferToImageBitmap" in copy ? copy.transferToImageBitmap() : copy,
      width: copy.width,
    };
  }

  // In pixels across the photo, the most that any slot of these slides draws.
  private neededWidths(
    slides: Slide[],
    photos: Record<string, Photo>,
    layouts: CollageLayout[]
  ): Map<string, number> {
    const widths = new Map<string, number>();
    for (const slide of slides) {
      const layout = layouts.find((l) => l.id === slide.layoutId);
      const boxes = layout
        ? slotBoxes(
            layout,
            { height: this.height, width: this.width },
            this.look
          )
        : [];
      slide.photoIds.forEach((id, slot) => {
        const photo = photos[id];
        if (!photo) return;
        const rect = boxes[slot]?.rect;
        const width = rect
          ? photo.width *
            slotImageScale(
              slide.slotCrops?.[slot] ?? DEFAULT_SLOT_CROP,
              photo,
              rect
            )
          : 0;
        widths.set(id, Math.max(widths.get(id) ?? 0, width));
      });
    }
    return widths;
  }
}

function drawWithCrop(
  ctx: Context2D,
  source: FrameSource,
  target: Rect,
  cropConfig: SlotCropConfig,
  progress: number
): void {
  const image = { height: source.height, width: source.width };
  const viewport = slotViewport(cropConfig, progress, image, target);
  const rects = drawRects(viewport, image, target);
  if (!rects) return;
  const { dest, source: from } = rects;
  ctx.drawImage(
    source,
    from.x,
    from.y,
    from.width,
    from.height,
    dest.x,
    dest.y,
    dest.width,
    dest.height
  );
}
