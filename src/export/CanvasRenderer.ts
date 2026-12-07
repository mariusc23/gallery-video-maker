import type {
  CollageLayout,
  Photo,
  ProjectSettings,
  Slide,
  SlotCropConfig,
} from "@/types";

import { DEFAULT_PROJECT_SETTINGS, DEFAULT_SLOT_CROP } from "@/types";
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
  slotViewport,
} from "@/utils/framing";
import { slotBoxes, type SlotLook } from "@/utils/slotBoxes";

export type FrameSource =
  HTMLCanvasElement | HTMLImageElement | OffscreenCanvas;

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
  private backdrops: Map<string, HTMLCanvasElement> = new Map();
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private height: number;
  private imageCache: Map<string, HTMLImageElement> = new Map();
  private look: RenderLook;
  private scratch: HTMLCanvasElement | null = null;
  private slotSources: Map<string, FrameSource> = new Map();

  private width: number;

  constructor(
    width: number,
    height: number,
    look: RenderLook = DEFAULT_PROJECT_SETTINGS
  ) {
    this.look = look;
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext("2d")!;
    this.width = width;
    this.height = height;
  }

  clear(): void {
    this.ctx.fillStyle = "#000000";
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  getContext(): CanvasRenderingContext2D {
    return this.ctx;
  }

  getHeight(): number {
    return this.height;
  }

  getWidth(): number {
    return this.width;
  }

  async preloadImages(photos: Record<string, Photo>): Promise<void> {
    const loadPromises = Object.values(photos).map(async (photo) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = photo.kind === "video" ? photo.thumbnail : photo.url;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () =>
          reject(new Error(`Failed to load image: ${photo.id}`));
      });
      this.imageCache.set(photo.id, img);
    });
    await Promise.all(loadPromises);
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
  ): HTMLCanvasElement {
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = this.width;
    tempCanvas.height = this.height;
    this.drawSlide(tempCanvas.getContext("2d")!, slide, layouts, time);
    return tempCanvas;
  }

  setSlotSource(slideId: string, slotIndex: number, source: FrameSource) {
    this.slotSources.set(`${slideId}:${slotIndex}`, source);
  }

  // Zooms the finished frame about its center, for the pulse on the beat.
  zoomFrame(scale: number): void {
    if (scale <= 1.0001) return;
    if (!this.scratch) {
      this.scratch = document.createElement("canvas");
      this.scratch.width = this.width;
      this.scratch.height = this.height;
    }
    this.scratch.getContext("2d")!.drawImage(this.canvas, 0, 0);
    this.ctx.drawImage(
      this.scratch,
      (-(scale - 1) * this.width) / 2,
      (-(scale - 1) * this.height) / 2,
      this.width * scale,
      this.height * scale
    );
  }

  private backdropFor(
    slotKey: string,
    image: HTMLImageElement,
    rect: Rect
  ): HTMLCanvasElement {
    const key = `${slotKey}:${Math.round(rect.width)}x${Math.round(rect.height)}`;
    let backdrop = this.backdrops.get(key);
    if (!backdrop) {
      backdrop = renderBackdrop(image, rect);
      this.backdrops.set(key, backdrop);
    }
    return backdrop;
  }

  private drawSlide(
    ctx: CanvasRenderingContext2D,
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

      const image = this.imageCache.get(photoId);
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
}

function drawWithCrop(
  ctx: CanvasRenderingContext2D,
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
