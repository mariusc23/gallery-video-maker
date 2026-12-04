import { beforeEach, describe, expect, it } from "vitest";

import { makePhoto, makeSlide } from "@/test/fixtures";

import { redo, replaceDocument, undo, useHistoryStore } from "./history";
import { useGalleryStore } from "./useGalleryStore";

const gallery = () => useGalleryStore.getState();

beforeEach(() => {
  replaceDocument({
    photos: { p1: makePhoto("p1"), p2: makePhoto("p2") },
    slides: [makeSlide("a", ["p1"]), makeSlide("b", ["p2"])],
  });
});

describe("applyTheme action", () => {
  it("applies settings and slides as one undo step", () => {
    gallery().applyTheme("cinematic");
    expect(gallery().settings.themeId).toBe("cinematic");
    expect(gallery().slides.map((s) => s.transition.type)).toEqual([
      "blur",
      "blur",
    ]);
    expect(useHistoryStore.getState().undoLabel).toBe("Apply Cinematic theme");

    undo();
    expect(gallery().settings.themeId).toBeUndefined();
    expect(gallery().slides.map((s) => s.transition.type)).toEqual([
      "fade",
      "fade",
    ]);
    expect(useHistoryStore.getState().undoLabel).toBeNull();

    redo();
    expect(gallery().settings.themeId).toBe("cinematic");
  });

  it("applies to the given slides only", () => {
    gallery().applyTheme("calm", ["b"]);
    expect(gallery().slides.map((s) => s.duration)).toEqual([90, 150]);
  });

  it("ignores an unknown theme", () => {
    gallery().applyTheme("missing");
    expect(useHistoryStore.getState().undoLabel).toBeNull();
  });
});
