import { describe, expect, it } from "vitest";

import { findTheme, type Theme, THEMES } from "@/data/themes";
import {
  makeAudioTrack,
  makePhoto,
  makeSlide,
  makeVideo,
} from "@/test/fixtures";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import { applyTheme, type ThemeInput } from "./applyTheme";

const theme = (id: string): Theme => findTheme(id)!;

const photos = {
  p1: makePhoto("p1"),
  p2: makePhoto("p2"),
  p3: makePhoto("p3"),
  v1: makeVideo("v1", 4),
};

const input = (overrides: Partial<ThemeInput> = {}): ThemeInput => ({
  audioTracks: [],
  photos,
  settings: DEFAULT_PROJECT_SETTINGS,
  slides: [
    makeSlide("a", ["p1"]),
    makeSlide("b", ["p2", "p3"], "split-horizontal"),
    makeSlide("c", ["p3"]),
  ],
  ...overrides,
});

describe("THEMES", () => {
  it("have unique ids and at least one transition each", () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
    for (const t of THEMES) expect(t.transitionTypes.length).toBeGreaterThan(0);
  });
});

describe("applyTheme", () => {
  it("sets the project background, caption style and theme id", () => {
    const { settings } = applyTheme(input(), theme("cinematic"));
    expect(settings.themeId).toBe("cinematic");
    expect(settings.backgroundColor).toBe("#000000");
    expect(settings.captionStyle.fontFamily).toContain("serif");
    expect(settings.aspectRatio).toBe(DEFAULT_PROJECT_SETTINGS.aspectRatio);
  });

  it("sets the beat pulse of the theme and turns it off for others", () => {
    const pulsing = applyTheme(input(), theme("energetic")).settings;
    expect(pulsing.beatPulse).toBeGreaterThan(0);
    expect(
      applyTheme(input({ settings: pulsing }), theme("calm")).settings.beatPulse
    ).toBe(0);
  });

  it("keeps the photo spacing and corners of the project", () => {
    const settings = {
      ...DEFAULT_PROJECT_SETTINGS,
      collageGap: 0.02,
      cornerRadius: 0.03,
    };
    const result = applyTheme(input({ settings }), theme("playful")).settings;
    expect(result).toMatchObject({ collageGap: 0.02, cornerRadius: 0.03 });
  });

  it("keeps caption style fields that the theme does not set", () => {
    const settings = {
      ...DEFAULT_PROJECT_SETTINGS,
      captionStyle: { ...DEFAULT_PROJECT_SETTINGS.captionStyle, weight: 700 },
    };
    const result = applyTheme(input({ settings }), theme("calm"));
    expect(result.settings.captionStyle).toMatchObject({ weight: 700 });
  });

  it("gives every slide the theme length and uses the transitions in turn", () => {
    const { slides } = applyTheme(input(), theme("playful"));
    expect(slides.map((s) => s.duration)).toEqual([75, 75, 75]);
    expect(slides.map((s) => s.transition)).toEqual([
      { duration: 12, type: "slide" },
      { duration: 12, type: "zoom" },
      { duration: 12, type: "rotate" },
    ]);
  });

  it("changes only the given slides", () => {
    const before = input();
    const { slides } = applyTheme(before, theme("calm"), ["b"]);
    expect(slides[0]).toBe(before.slides[0]);
    expect(slides[2]).toBe(before.slides[2]);
    expect(slides[1].duration).toBe(150);
  });

  it("keeps the length of clip slides", () => {
    const clip = { ...makeSlide("clip", ["v1"]), duration: 120 };
    const { slides } = applyTheme(input({ slides: [clip] }), theme("classic"));
    expect(slides[0].duration).toBe(120);
    expect(slides[0].transition.type).toBe("fade");
  });

  it("moves all photos of a slide one way and alternates between slides", () => {
    const { slides } = applyTheme(input(), theme("calm"));
    const motions = slides.flatMap((s) => s.slotCrops!.map((c) => c.motion));
    expect(motions.every(Boolean)).toBe(true);
    expect(motions.map((motion) => motion!.start.scale === 1)).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });

  it("gives blurred slides no motion and skips them in the alternation", () => {
    const blurred = { ...makeSlide("title", ["p1"]), blurred: true };
    const { slides } = applyTheme(
      input({
        slides: [blurred, makeSlide("a", ["p1"]), makeSlide("b", ["p2"])],
      }),
      theme("calm")
    );
    expect(slides[0].slotCrops?.[0]?.motion).toBeUndefined();
    expect(slides[1].slotCrops![0].motion!.start.scale).toBe(1);
    expect(slides[2].slotCrops![0].motion!.start.scale).toBeGreaterThan(1);
  });

  it("removes motion when the theme has none", () => {
    const moving = applyTheme(input(), theme("energetic")).slides;
    const { slides } = applyTheme(input({ slides: moving }), theme("classic"));
    expect(slides.every((s) => s.slotCrops!.every((c) => !c.motion))).toBe(
      true
    );
    expect(slides[0].slotCrops![0]).not.toHaveProperty("motion");
  });

  it("leaves video slots without motion", () => {
    const clip = makeSlide("clip", ["v1"]);
    const { slides } = applyTheme(input({ slides: [clip] }), theme("calm"));
    expect(slides[0].slotCrops![0]).toEqual(clip.slotCrops![0]);
  });

  it("fits slides to the music beats when the theme counts beats", () => {
    const beats = Array.from({ length: 40 }, (_, i) => (i + 1) * 0.5);
    const audioTracks = [makeAudioTrack("m", 30, { beats })];
    const { slides } = applyTheme(input({ audioTracks }), theme("energetic"));
    expect(slides.map((s) => s.duration)).toEqual([30, 30, 30]);
  });

  it("keeps the length of other slides while fitting the given ones to beats", () => {
    const beats = Array.from({ length: 40 }, (_, i) => (i + 1) * 0.5);
    const audioTracks = [makeAudioTrack("m", 30, { beats })];
    const { slides } = applyTheme(input({ audioTracks }), theme("energetic"), [
      "b",
      "c",
    ]);
    expect(slides.map((s) => s.duration)).toEqual([90, 30, 30]);
  });

  it("uses the theme length when there is no music", () => {
    const { slides } = applyTheme(input(), theme("energetic"));
    expect(slides.map((s) => s.duration)).toEqual([45, 45, 45]);
  });
});
