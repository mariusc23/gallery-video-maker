import { describe, expect, it } from "vitest";

import type { Slide } from "@/types";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { makePhoto, makeSlide } from "@/test/fixtures";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";
import { makeTitleSlide } from "@/utils/titleSlides";

import { buildFcpxmlProject } from "./buildFcpxmlProject";
import {
  backgroundFill,
  BASIC_TITLE_UID,
  finalCutFontName,
  finalCutTitle,
} from "./finalCutTitles";

function build(slides: Slide[], backgroundColor?: string) {
  return buildFcpxmlProject({
    backgroundColor,
    fps: 30,
    height: 1080,
    layouts: COLLAGE_LAYOUTS,
    name: "Test",
    photos: { p: makePhoto("p") },
    slides,
    width: 1920,
  });
}

function element(xml: string, tag: string, containing: string): string {
  const match = new RegExp(`<${tag} [^>]*${containing}[^>]*>`).exec(xml);
  if (!match) throw new Error(`No <${tag}> with ${containing}`);
  return match[0];
}

describe("titles in the Final Cut project", () => {
  it("shows a title slide as a Basic Title over its background color", () => {
    const title = makeTitleSlide(
      { subtitle: "Summer", text: "Italy & France" },
      { backgroundColor: "#336699", id: "t" }
    );
    const { mediaFiles, xml } = build([title]);

    expect(mediaFiles).toEqual([
      expect.objectContaining({
        fileName: "background-336699.png",
        fill: "#336699",
        height: 1080,
        photoId: "",
        width: 1920,
      }),
    ]);
    expect(xml).toContain(`uid="${BASIC_TITLE_UID}"`);
    expect(element(xml, "video", 'name="Background"')).toContain('lane="1"');
    expect(element(xml, "title", 'name="Slide 1 caption"')).toContain(
      'lane="2"'
    );
    expect(xml).toContain(
      '<text-style ref="ts1-1">Italy &amp; France</text-style>'
    );
    expect(xml).toContain('<text-style ref="ts1-2">\nSummer</text-style>');
    expect(xml).toMatch(
      /<text-style-def id="ts1-1">\s*<text-style [^>]*fontFace="Bold"/
    );
  });

  it("puts a caption above the media of a photo slide", () => {
    const slide: Slide = {
      ...makeSlide("a", ["p"]),
      caption: { position: "bottom", text: "Hello" },
    };
    const { mediaFiles, xml } = build([slide]);
    expect(mediaFiles.some((media) => media.fill)).toBe(false);
    expect(element(xml, "video", 'name="p-crop"')).toContain('lane="1"');
    const title = xml.slice(xml.indexOf("<title "), xml.indexOf("</title>"));
    expect(title).toContain('lane="2"');
    expect(title).toMatch(/<adjust-transform position="0 -\d/);
  });

  it("adds no background image for a black background", () => {
    const { mediaFiles, xml } = build([makeSlide("a", ["p"])], "#000");
    expect(mediaFiles.some((media) => media.fill)).toBe(false);
    expect(xml).not.toContain("Basic Title");
  });

  it("fills every slide with the project background color", () => {
    const { mediaFiles, xml } = build(
      [makeSlide("a", ["p"]), makeSlide("b", ["p"])],
      "#FFF"
    );
    expect(mediaFiles.filter((media) => media.fill)).toHaveLength(1);
    expect(xml.match(/name="Background" offset="0s" ref=/g)).toHaveLength(2);
  });
});

describe("finalCutTitle", () => {
  const style = { ...DEFAULT_PROJECT_SETTINGS.captionStyle, shadow: false };

  it("places top captions above the centre and bottom captions below it", () => {
    const at = (position: "bottom" | "top") =>
      Number(
        finalCutTitle(
          { position, text: "Hi" },
          style,
          { height: 1080, width: 1920 },
          "caption",
          "x"
        )!.position.split(" ")[1]
      );
    expect(at("top")).toBeGreaterThan(0);
    expect(at("bottom")).toBeLessThan(0);
  });

  it("gives font sizes for a 1080-line frame at any resolution", () => {
    const size = (height: number) =>
      finalCutTitle(
        { position: "center", text: "Hi" },
        style,
        { height, width: (height * 16) / 9 },
        "caption",
        "x"
      )!.styles[0].attrs.fontSize as number;
    expect(size(2160)).toBeCloseTo(size(1080));
  });
});

describe("backgroundFill", () => {
  it("normalizes hex colors and skips black and unknown values", () => {
    expect(backgroundFill("#ABC")).toBe("#aabbcc");
    expect(backgroundFill("#000000")).toBeNull();
    expect(backgroundFill("rgb(1, 2, 3)")).toBeNull();
    expect(backgroundFill(undefined)).toBeNull();
  });
});

describe("finalCutFontName", () => {
  it("picks the first font of the stack that a Mac has", () => {
    expect(finalCutFontName("Didot, 'Bodoni 72', Georgia, serif")).toBe(
      "Didot"
    );
    expect(finalCutFontName("Inter, system-ui, sans-serif")).toBe(
      "Helvetica Neue"
    );
  });
});
