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

const DARK_BOX = "rgba(0, 0, 0, 0.45)";
const LIGHT_BOX = "rgba(255, 255, 255, 0.75)";

export type SlideLook = Pick<
  ProjectSettings,
  "backgroundColor" | "captionStyle"
>;

// The box must contrast with the text, so dark text gets a light box.
export function captionBoxColor(textColor: string): string {
  const rgb = parseHexColor(textColor);
  if (!rgb) return DARK_BOX;
  const [red, green, blue] = rgb.map((channel) => channel / 255);
  const brightness = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return brightness < 0.5 ? LIGHT_BOX : DARK_BOX;
}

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
    ctx.fillStyle = captionBoxColor(color);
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

function parseHexColor(color: string): null | number[] {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return null;
  const hex =
    match[1].length === 3
      ? [...match[1]].map((digit) => digit + digit).join("")
      : match[1];
  return [0, 2, 4].map((start) => parseInt(hex.slice(start, start + 2), 16));
}
