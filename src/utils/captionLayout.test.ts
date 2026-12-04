import { describe, expect, it } from "vitest";

import type { CaptionStyle, SlideCaption } from "@/types";

import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import {
  captionFont,
  captionOpacity,
  layoutCaption,
  type MeasureText,
  wrap,
} from "./captionLayout";

const style: CaptionStyle = {
  ...DEFAULT_PROJECT_SETTINGS.captionStyle,
  fontFamily: "Test",
  shadow: false,
};
const landscape = { height: 1080, width: 1920 };
const fontSize = (font: string) => Number(/([\d.]+)px/.exec(font)![1]);
const measure: MeasureText = (text, font) => text.length * fontSize(font) * 0.5;

function caption(overrides: Partial<SlideCaption> = {}): SlideCaption {
  return { position: "bottom", text: "Hello", ...overrides };
}

describe("wrap", () => {
  const font = captionFont(10, 400, "Test");

  it("keeps text that fits on one line", () => {
    expect(wrap("one two", font, 100, measure)).toEqual(["one two"]);
  });

  it("breaks between words when a line gets too wide", () => {
    expect(wrap("aaaa bbbb cccc", font, 50, measure)).toEqual([
      "aaaa bbbb",
      "cccc",
    ]);
  });

  it("breaks a word that is wider than the line", () => {
    expect(wrap("abcdefghijkl", font, 25, measure)).toEqual([
      "abcde",
      "fghij",
      "kl",
    ]);
  });

  it("starts a new line at each line break in the text", () => {
    expect(wrap("one\ntwo", font, 1000, measure)).toEqual(["one", "two"]);
  });
});

describe("layoutCaption", () => {
  it("returns nothing when the caption has no text", () => {
    expect(
      layoutCaption(caption({ text: "  " }), style, landscape, measure)
    ).toBeNull();
  });

  it("sizes text from the short side of the frame and the style scale", () => {
    const base = layoutCaption(caption(), style, landscape, measure)!;
    const portrait = layoutCaption(
      caption(),
      style,
      { height: 1920, width: 1080 },
      measure
    )!;
    const doubled = layoutCaption(
      caption(),
      { ...style, scale: 2 },
      landscape,
      measure
    )!;
    expect(base.lines[0].size).toBeCloseTo(1080 * 0.055);
    expect(portrait.lines[0].size).toBeCloseTo(base.lines[0].size);
    expect(doubled.lines[0].size).toBeCloseTo(base.lines[0].size * 2);
  });

  it("makes title slide text larger than a caption", () => {
    const plain = layoutCaption(caption(), style, landscape, measure)!;
    const title = layoutCaption(caption(), style, landscape, measure, "title")!;
    expect(title.lines[0].size).toBeGreaterThan(plain.lines[0].size);
    expect(title.lines[0].font).toMatch(/^700 /);
  });

  it("centres every line horizontally", () => {
    const layout = layoutCaption(caption(), style, landscape, measure)!;
    expect(layout.lines[0].x).toBe(960);
    expect(layout.box.x + layout.box.width / 2).toBeCloseTo(960);
  });

  it("keeps the text inside the safe margins at the top and the bottom", () => {
    const top = layoutCaption(
      caption({ position: "top" }),
      style,
      landscape,
      measure
    )!;
    const bottom = layoutCaption(
      caption({ position: "bottom" }),
      style,
      landscape,
      measure
    )!;
    const lineHeight = top.lines[0].size * 1.2;
    expect(top.lines[0].y - lineHeight / 2).toBeCloseTo(1080 * 0.07);
    expect(bottom.lines[0].y + lineHeight / 2).toBeCloseTo(1080 * 0.93);
  });

  it("centres the block vertically for the centre position", () => {
    const layout = layoutCaption(
      caption({ position: "center", subtitle: "Sub" }),
      style,
      landscape,
      measure
    )!;
    const first = layout.lines[0];
    const last = layout.lines.at(-1)!;
    const top = first.y - (first.size * 1.2) / 2;
    const bottom = last.y + (last.size * 1.2) / 2;
    expect((top + bottom) / 2).toBeCloseTo(540);
  });

  it("puts the smaller subtitle below the text", () => {
    const layout = layoutCaption(
      caption({ subtitle: "Subtitle" }),
      style,
      landscape,
      measure
    )!;
    expect(layout.lines.map((line) => line.text)).toEqual([
      "Hello",
      "Subtitle",
    ]);
    expect(layout.lines[1].size).toBeCloseTo(layout.lines[0].size / 2);
    expect(layout.lines[1].y).toBeGreaterThan(layout.lines[0].y);
  });

  it("wraps long text to the width inside the side margins", () => {
    const layout = layoutCaption(
      caption({ text: Array(30).fill("word").join(" ") }),
      style,
      landscape,
      measure
    )!;
    expect(layout.lines.length).toBeGreaterThan(1);
    for (const line of layout.lines) {
      expect(measure(line.text, line.font)).toBeLessThanOrEqual(1920 * 0.88);
    }
  });

  it("adds a shadow only when the style asks for one", () => {
    expect(layoutCaption(caption(), style, landscape, measure)!.shadow).toBe(
      null
    );
    expect(
      layoutCaption(caption(), { ...style, shadow: true }, landscape, measure)!
        .shadow
    ).not.toBeNull();
  });
});

describe("captionOpacity", () => {
  it("fades in over the start of the slide and then stays opaque", () => {
    expect(captionOpacity(0, 90)).toBe(0);
    expect(captionOpacity(6.75, 90)).toBeCloseTo(0.5);
    expect(captionOpacity(13.5, 90)).toBe(1);
    expect(captionOpacity(80, 90)).toBe(1);
  });

  it("fades at the same point of the slide at any frame rate", () => {
    expect(captionOpacity(5, 90)).toBeCloseTo(captionOpacity(10, 180));
  });
});
