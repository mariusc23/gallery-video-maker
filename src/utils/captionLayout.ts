import type { CaptionEmphasis, CaptionStyle, SlideCaption } from "@/types";

export type { CaptionEmphasis } from "@/types";

export interface CaptionLayout {
  box: Rect;
  boxRadius: number;
  lines: CaptionLine[];
  shadow: CaptionShadow | null;
}

export interface CaptionLine {
  font: string;
  size: number;
  text: string;
  x: number;
  y: number; // vertical centre of the line
}

export interface CaptionShadow {
  blur: number;
  color: string;
  offsetY: number;
}

export interface FrameSize {
  height: number;
  width: number;
}

export type MeasureText = (text: string, font: string) => number;

export interface Rect {
  height: number;
  width: number;
  x: number;
  y: number;
}

const BASE_SIZE: Record<CaptionEmphasis, number> = {
  caption: 0.055,
  title: 0.09,
};
const FADE_IN_FRACTION = 0.15;
const LINE_HEIGHT = 1.2;
const MARGIN_X = 0.06;
const MARGIN_Y = 0.07;
const SUBTITLE_GAP = 0.35;
const SUBTITLE_SIZE = 0.5;
const BOX_PADDING = 0.4;
const WEIGHT: Record<CaptionEmphasis, number> = { caption: 600, title: 700 };

export function captionFont(
  size: number,
  weight: number,
  fontFamily: string
): string {
  return `${weight} ${formatPx(size)}px ${fontFamily}`;
}

export function captionOpacity(frame: number, frames: number): number {
  const fadeFrames = Math.max(1, frames * FADE_IN_FRACTION);
  return Math.min(1, Math.max(0, frame / fadeFrames));
}

// Sizes follow the short side of the frame so that captions in portrait and
// square frames have the same weight as in landscape.
export function layoutCaption(
  caption: SlideCaption,
  style: CaptionStyle,
  frame: FrameSize,
  measure: MeasureText,
  emphasis: CaptionEmphasis = "caption"
): CaptionLayout | null {
  const text = caption.text.trim();
  const subtitle = caption.subtitle?.trim() ?? "";
  if (!text && !subtitle) return null;

  const unit = Math.min(frame.width, frame.height);
  const mainSize = unit * BASE_SIZE[emphasis] * style.scale;
  const subSize = mainSize * SUBTITLE_SIZE;
  const maxWidth = frame.width * (1 - 2 * MARGIN_X);
  const mainFont = captionFont(mainSize, WEIGHT[emphasis], style.fontFamily);
  const subFont = captionFont(subSize, 400, style.fontFamily);

  const blocks = [
    ...(text
      ? [
          {
            font: mainFont,
            lines: wrap(text, mainFont, maxWidth, measure),
            size: mainSize,
          },
        ]
      : []),
    ...(subtitle
      ? [
          {
            font: subFont,
            lines: wrap(subtitle, subFont, maxWidth, measure),
            size: subSize,
          },
        ]
      : []),
  ];

  const gap = text && subtitle ? mainSize * SUBTITLE_GAP : 0;
  const blockHeight =
    blocks.reduce(
      (sum, block) => sum + block.lines.length * block.size * LINE_HEIGHT,
      0
    ) + gap;

  const marginY = frame.height * MARGIN_Y;
  const top =
    caption.position === "top"
      ? marginY
      : caption.position === "bottom"
        ? frame.height - marginY - blockHeight
        : (frame.height - blockHeight) / 2;

  const lines: CaptionLine[] = [];
  let y = top;
  blocks.forEach((block, index) => {
    if (index > 0) y += gap;
    for (const line of block.lines) {
      const lineHeight = block.size * LINE_HEIGHT;
      lines.push({
        font: block.font,
        size: block.size,
        text: line,
        x: frame.width / 2,
        y: y + lineHeight / 2,
      });
      y += lineHeight;
    }
  });

  const padding = mainSize * BOX_PADDING;
  const widest = Math.max(
    ...lines.map((line) => measure(line.text, line.font))
  );
  const boxWidth = Math.min(frame.width, widest + padding * 2);

  return {
    box: {
      height: blockHeight + padding,
      width: boxWidth,
      x: (frame.width - boxWidth) / 2,
      y: top - padding / 2,
    },
    boxRadius: padding / 2,
    lines,
    shadow: style.shadow
      ? {
          blur: mainSize * 0.15,
          color: "rgba(0, 0, 0, 0.6)",
          offsetY: mainSize * 0.04,
        }
      : null,
  };
}

export function wrap(
  text: string,
  font: string,
  maxWidth: number,
  measure: MeasureText
): string[] {
  return text.split("\n").flatMap((paragraph) => {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) return [""];
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate, font) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      current = "";
      for (const piece of breakWord(word, font, maxWidth, measure)) {
        if (current) lines.push(current);
        current = piece;
      }
    }
    if (current) lines.push(current);
    return lines;
  });
}

function breakWord(
  word: string,
  font: string,
  maxWidth: number,
  measure: MeasureText
): string[] {
  if (measure(word, font) <= maxWidth) return [word];
  const pieces: string[] = [];
  let current = "";
  for (const char of word) {
    if (current && measure(current + char, font) > maxWidth) {
      pieces.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

function formatPx(value: number): string {
  return String(Math.round(value * 100) / 100);
}
