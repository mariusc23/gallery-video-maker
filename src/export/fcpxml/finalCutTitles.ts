import type { CaptionStyle, SlideCaption } from "@/types";

import {
  type CaptionEmphasis,
  layoutCaption,
  type MeasureText,
} from "@/utils/captionLayout";

export const BASIC_TITLE_UID =
  ".../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti";

// Final Cut title templates are authored for a 1080-line frame and scale with
// the project, so font sizes are given in 1080-line units.
const TITLE_REFERENCE_HEIGHT = 1080;

const FINAL_CUT_FONTS = new Set([
  "Arial Narrow",
  "Arial Rounded MT Bold",
  "Avenir Next Condensed",
  "Bodoni 72",
  "Bradley Hand",
  "Didot",
  "Georgia",
  "Helvetica Neue",
  "Menlo",
  "New York",
  "SF Pro Rounded",
  "Times New Roman",
]);

export interface FinalCutTitle {
  position: string;
  runs: { styleId: string; text: string }[];
  styles: { attrs: Record<string, number | string>; id: string }[];
}

export function approximateMeasure(text: string, font: string): number {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16);
  return text.length * size * 0.55;
}

export function backgroundFill(color: string | undefined): null | string {
  const rgb = parseHexColor(color);
  if (!rgb || rgb.every((channel) => channel === 0)) return null;
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

export function finalCutFontName(fontFamily: string): string {
  const families = fontFamily
    .split(",")
    .map((family) => family.trim().replace(/^['"]|['"]$/g, ""));
  return (
    families.find((family) => FINAL_CUT_FONTS.has(family)) ?? "Helvetica Neue"
  );
}

export function finalCutTitle(
  caption: SlideCaption,
  style: CaptionStyle,
  frame: { height: number; width: number },
  emphasis: CaptionEmphasis,
  idPrefix: string,
  measure: MeasureText = approximateMeasure
): FinalCutTitle | null {
  const layout = layoutCaption(caption, style, frame, measure, emphasis);
  if (!layout) return null;

  const toReference = TITLE_REFERENCE_HEIGHT / frame.height;
  const fontColor = colorComponents(style.color);
  const font = finalCutFontName(style.fontFamily);
  const groups: { lines: string[]; size: number }[] = [];
  for (const line of layout.lines) {
    const group = groups.at(-1);
    if (group && group.size === line.size) group.lines.push(line.text);
    else groups.push({ lines: [line.text], size: line.size });
  }

  const styles = groups.map((group, index) => ({
    attrs: {
      alignment: "center",
      font,
      fontColor,
      fontFace: index === 0 && caption.text.trim() ? "Bold" : "Regular",
      fontSize: round(group.size * toReference),
      ...(style.shadow
        ? {
            shadowBlurRadius: round(group.size * 0.15 * toReference),
            shadowColor: "0 0 0 0.6",
            shadowOffset: `${round(group.size * 0.04 * toReference)} 270`,
          }
        : {}),
    },
    id: `${idPrefix}-${index + 1}`,
  }));

  const first = layout.lines[0];
  const last = layout.lines.at(-1)!;
  const top = first.y - (first.size * 1.2) / 2;
  const bottom = last.y + (last.size * 1.2) / 2;
  const centerY = frame.height / 2 - (top + bottom) / 2;

  return {
    position: `0 ${round((centerY / frame.height) * 100)}`,
    runs: groups.map((group, index) => ({
      styleId: styles[index].id,
      text: (index > 0 ? "\n" : "") + group.lines.join("\n"),
    })),
    styles,
  };
}

function colorComponents(color: string): string {
  const rgb = parseHexColor(color) ?? [255, 255, 255];
  return [...rgb.map((channel) => round(channel / 255)), 1].join(" ");
}

function parseHexColor(
  color: string | undefined
): [number, number, number] | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color?.trim() ?? "");
  if (!match) return null;
  const hex =
    match[1].length === 3
      ? [...match[1]].map((digit) => digit + digit).join("")
      : match[1];
  return [0, 2, 4].map((start) =>
    parseInt(hex.slice(start, start + 2), 16)
  ) as [number, number, number];
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
