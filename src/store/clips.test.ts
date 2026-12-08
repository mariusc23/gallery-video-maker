import { beforeEach, describe, expect, it } from "vitest";

import { makePhoto, makeSlide, makeVideo } from "@/test/fixtures";

import {
  recordChange,
  redo,
  replaceDocument,
  undo,
  useHistoryStore,
} from "./history";
import { useGalleryStore } from "./useGalleryStore";

const gallery = () => useGalleryStore.getState();
const slide = (id: string) => gallery().slides.find((s) => s.id === id)!;

beforeEach(() => {
  replaceDocument({
    photos: {
      p1: makePhoto("p1"),
      p2: makePhoto("p2", 0.75),
      v1: makeVideo("v1", 4),
      v2: makeVideo("v2", 10),
    },
    slides: [
      makeSlide("clip", ["v1"]),
      makeSlide("collage", ["v2", "p1"], "split-horizontal"),
    ],
  });
});

describe("clip slides", () => {
  it("take their length from the clip when loaded", () => {
    expect(slide("clip").duration).toBe(120);
    expect(slide("collage").duration).toBe(90);
  });

  it("follow the trim, and undo restores the length", () => {
    gallery().updateSlotCrop("clip", 0, { trimEnd: 90, trimStart: 30 });
    expect(slide("clip").duration).toBe(60);
    undo();
    expect(slide("clip").duration).toBe(120);
    redo();
    expect(slide("clip").duration).toBe(60);
  });

  it("ignore a duration change", () => {
    gallery().updateSlide("clip", { duration: 30 });
    expect(slide("clip").duration).toBe(120);
  });

  it("keep their length in a batch duration change", () => {
    gallery().batchUpdateSlides(["clip", "collage"], { duration: 45 });
    expect(slide("clip").duration).toBe(120);
    expect(slide("collage").duration).toBe(45);
  });

  it("change length when the layout makes the clip the only slot", () => {
    gallery().updateSlide("collage", { layoutId: "single", photoIds: ["v2"] });
    expect(slide("collage").duration).toBe(300);
  });

  it("go back to a slider duration when a photo replaces the clip", () => {
    gallery().updateSlide("clip", { photoIds: ["p1"] });
    expect(slide("clip").duration).toBe(120);
    gallery().updateSlide("clip", { duration: 60 });
    expect(slide("clip").duration).toBe(60);
  });

  it("trim and the length change are one undo step", () => {
    recordChange("Trim clip", () =>
      gallery().updateSlotCrop("clip", 0, { trimStart: 60 })
    );
    expect(slide("clip").duration).toBe(60);
    undo();
    expect(slide("clip").duration).toBe(120);
    expect(slide("clip").slotCrops?.[0].trimStart).toBeUndefined();
  });

  it("are not paired with photos by the automatic layout", () => {
    gallery().createSlidesAutoLayout(["p2", "v1", "p2"]);
    const created = gallery().slides.slice(2);
    expect(created.map((s) => [s.layoutId, s.photoIds])).toEqual([
      ["single", ["p2"]],
      ["single", ["v1"]],
      ["single", ["p2"]],
    ]);
    expect(created[1].duration).toBe(120);
  });

  it("follow the speed in one undo step with a clear label", () => {
    recordChange("Set clip speed to 2×", () =>
      gallery().updateSlotCrop("clip", 0, { speed: 2 })
    );
    expect(slide("clip").duration).toBe(60);
    expect(useHistoryStore.getState().undoLabel).toBe("Set clip speed to 2×");
    undo();
    expect(slide("clip").duration).toBe(120);
    expect(slide("clip").slotCrops?.[0].speed).toBeUndefined();
    redo();
    expect(slide("clip").duration).toBe(60);
  });

  it("keep the trim when the speed changes", () => {
    gallery().updateSlotCrop("clip", 0, { trimEnd: 90, trimStart: 30 });
    gallery().updateSlotCrop("clip", 0, { speed: 0.5 });
    expect(slide("clip").duration).toBe(120);
    expect(slide("clip").slotCrops?.[0]).toMatchObject({
      trimEnd: 90,
      trimStart: 30,
    });
  });

  it("keep the length of a collage when a clip in it changes speed", () => {
    gallery().updateSlotCrop("collage", 0, { speed: 4 });
    expect(slide("collage").duration).toBe(90);
  });

  it("go back to normal speed when other media replaces the clip", () => {
    gallery().updateSlotCrop("clip", 0, { speed: 2 });
    gallery().placeMediaInSlot("clip", 0, "v2");
    expect(slide("clip").slotCrops?.[0].speed).toBeUndefined();
    expect(slide("clip").duration).toBe(300);
  });

  it("get a valid speed when a document loads", () => {
    const loaded = makeSlide("loaded", ["v1"]);
    loaded.slotCrops = [
      { objectFit: "cover", offsetX: 0, offsetY: 0, speed: Number.NaN },
    ];
    const fast = makeSlide("fast", ["v1"]);
    fast.slotCrops = [{ objectFit: "cover", offsetX: 0, offsetY: 0, speed: 3 }];
    replaceDocument({
      photos: { v1: makeVideo("v1", 4) },
      slides: [loaded, fast],
    });
    expect(slide("loaded").slotCrops?.[0].speed).toBeUndefined();
    expect(slide("loaded").duration).toBe(120);
    expect(slide("fast").slotCrops?.[0].speed).toBe(4);
    expect(slide("fast").duration).toBe(30);
  });
});
