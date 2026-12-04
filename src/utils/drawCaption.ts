import type { CaptionStyle, ProjectSettings, Slide } from "@/types";

import { isTitleSlide } from "@/data/layouts";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import {
  type CaptionLayout,
  captionOpacity,
  layoutCaption,
  type MeasureText,
} from "./captionLayout";

export type CaptionContext =
  CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type SlideLook = Pick<
  ProjectSettings,
  "backgroundColor" | "captionStyle"
>;

export function drawCaptionLayout(
  ctx: CaptionContext,
  layout: CaptionLayout,
  color: string,
  background: boolean,
  opacity: number
): void {
  ctx.save();
  ctx.globalAlpha *= opacity;

  if (background) {
    const { height, width, x, y } = layout.box;
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, layout.boxRadius);
    ctx.fill();
  }

  if (layout.shadow) {
    ctx.shadowBlur = layout.shadow.blur;
    ctx.shadowColor = layout.shadow.color;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = layout.shadow.offsetY;
  }
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const line of layout.lines) {
    ctx.font = line.font;
    ctx.fillText(line.text, line.x, line.y);
  }
  ctx.restore();
}

// Preview and export both call this, so wrap points and positions match.
export function drawSlideCaption(
  ctx: CaptionContext,
  slide: Slide,
  look: SlideLook,
  frame: { height: number; width: number },
  time: { frame: number; frames: number }
): void {
  if (!slide.caption) return;
  const style = resolveCaptionStyle(look.captionStyle);
  const measure: MeasureText = (text, font) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };
  const layout = layoutCaption(
    slide.caption,
    style,
    frame,
    measure,
    isTitleSlide(slide) ? "title" : "caption"
  );
  if (!layout) return;
  drawCaptionLayout(
    ctx,
    layout,
    style.color,
    style.background ?? false,
    captionOpacity(time.frame, time.frames)
  );
}

export function resolveCaptionStyle(
  style: Partial<CaptionStyle> | undefined
): CaptionStyle {
  return { ...DEFAULT_PROJECT_SETTINGS.captionStyle, ...style };
}

export function slideBackground(slide: Slide, look: SlideLook): string {
  return slide.backgroundColor ?? look.backgroundColor;
}
