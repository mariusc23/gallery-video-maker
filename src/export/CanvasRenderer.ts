import type { CollageLayout, Photo, Slide, SlotCropConfig } from "@/types";

import { DEFAULT_PROJECT_SETTINGS, DEFAULT_SLOT_CROP } from "@/types";
import {
  calculateContainDestRect,
  calculateCropSourceRect,
} from "@/utils/cropUtils";
import {
  drawSlideCaption,
  slideBackground,
  type SlideLook,
} from "@/utils/drawCaption";

export type FrameSource =
  HTMLCanvasElement | HTMLImageElement | OffscreenCanvas;

// Position inside a slide, in output frames.
export interface SlideTime {
  frame: number;
  frames: number;
}

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private height: number;
  private imageCache: Map<string, HTMLImageElement> = new Map();
  private look: SlideLook;
  private slotSources: Map<string, FrameSource> = new Map();
  private width: number;

  constructor(
    width: number,
    height: number,
    look: SlideLook = DEFAULT_PROJECT_SETTINGS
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

  clearSlotSources(slideId: string): void {
    for (const key of [...this.slotSources.keys()]) {
      if (key.startsWith(`${slideId}:`)) this.slotSources.delete(key);
    }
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

    layout.slots.forEach((slot, idx) => {
      const photoId = slide.photoIds[idx];
      if (!photoId) return;

      const source =
        this.slotSources.get(`${slide.id}:${idx}`) ??
        this.imageCache.get(photoId);
      if (!source) return;

      drawWithCrop(
        ctx,
        source,
        (slot.x / 100) * this.width,
        (slot.y / 100) * this.height,
        (slot.width / 100) * this.width,
        (slot.height / 100) * this.height,
        slide.slotCrops?.[idx] ?? DEFAULT_SLOT_CROP
      );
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
  x: number,
  y: number,
  targetWidth: number,
  targetHeight: number,
  cropConfig: SlotCropConfig
): void {
  const { sourceH, sourceW, sourceX, sourceY } = calculateCropSourceRect(
    cropConfig,
    source.width,
    source.height,
    targetWidth,
    targetHeight
  );

  if (cropConfig.objectFit === "contain") {
    const { destH, destW, destX, destY } = calculateContainDestRect(
      source.width,
      source.height,
      targetWidth,
      targetHeight
    );
    ctx.drawImage(
      source,
      sourceX,
      sourceY,
      sourceW,
      sourceH,
      x + destX,
      y + destY,
      destW,
      destH
    );
  } else {
    ctx.drawImage(
      source,
      sourceX,
      sourceY,
      sourceW,
      sourceH,
      x,
      y,
      targetWidth,
      targetHeight
    );
  }
}
