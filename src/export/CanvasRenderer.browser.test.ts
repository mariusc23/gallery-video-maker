import { describe, expect, it } from "vitest";

import type { Photo, Slide, SlotCropConfig } from "@/types";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { comparePixels, makeTestPhoto } from "@/test/renderParity";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import { CanvasRenderer } from "./CanvasRenderer";
import { offscreenSurface, type RenderSurface } from "./renderSurface";

const WIDTH = 160;
const HEIGHT = 90;

function slide(
  id: string,
  photoIds: string[],
  slotCrops?: SlotCropConfig[]
): Slide {
  return {
    duration: 30,
    id,
    layoutId: "single",
    photoIds,
    slotCrops,
    transition: { duration: 6, type: "fade" },
  };
}

function watchedRenderer() {
  const decoded: { bitmap: ImageBitmap; id: string }[] = [];
  const surface: RenderSurface = {
    createCanvas: offscreenSurface.createCanvas,
    loadImage: async (photo) => {
      const bitmap = (await offscreenSurface.loadImage(photo)) as ImageBitmap;
      decoded.push({ bitmap, id: photo.id });
      return bitmap;
    },
  };
  const renderer = new CanvasRenderer(
    WIDTH,
    HEIGHT,
    DEFAULT_PROJECT_SETTINGS,
    surface
  );
  return { decoded, renderer };
}

describe("a renderer that holds the photos of some slides", () => {
  it("decodes only their photos and closes the photos of other slides", async () => {
    const photos: Record<string, Photo> = {
      first: await makeTestPhoto("first", 120, 90),
      second: await makeTestPhoto("second", 120, 90),
      third: await makeTestPhoto("third", 120, 90),
      unused: await makeTestPhoto("unused", 120, 90),
    };
    const { decoded, renderer } = watchedRenderer();

    await renderer.holdImagesFor(
      [slide("one", ["first"]), slide("two", ["second"])],
      photos,
      COLLAGE_LAYOUTS
    );
    await renderer.holdImagesFor(
      [slide("two", ["second"]), slide("three", ["third"])],
      photos,
      COLLAGE_LAYOUTS
    );

    expect(decoded.map(({ bitmap, id }) => [id, bitmap.width])).toEqual([
      ["first", 0],
      ["second", 120],
      ["third", 120],
    ]);
  });

  it("keeps a large photo at the size its slot draws, with the same picture", async () => {
    const photos = { large: await makeTestPhoto("large", 1600, 1200) };
    const { decoded, renderer } = watchedRenderer();
    const shown = slide("one", ["large"]);

    await renderer.holdImagesFor([shown], photos, COLLAGE_LAYOUTS);
    renderer.renderSlide(shown, photos, COLLAGE_LAYOUTS, {
      frame: 0,
      frames: 30,
    });

    expect(decoded[0].bitmap.width).toBe(0);
    const full = await offscreenSurface.loadImage(photos.large);
    const expected = new OffscreenCanvas(WIDTH, HEIGHT).getContext("2d")!;
    expected.imageSmoothingQuality = "high";
    expected.drawImage(full, 0, 150, 1600, 900, 0, 0, WIDTH, HEIGHT);
    const difference = comparePixels(
      renderer.getContext().getImageData(0, 0, WIDTH, HEIGHT),
      expected.getImageData(0, 0, WIDTH, HEIGHT)
    );
    expect(difference.differentPixels).toBeLessThan(0.01);
    expect(difference.meanDifference).toBeLessThan(2);
  });

  it("decodes a photo again when a later slide draws it larger", async () => {
    const photos = { large: await makeTestPhoto("large", 1600, 1200) };
    const { decoded, renderer } = watchedRenderer();
    const whole = slide("one", ["large"]);
    const zoomed = slide(
      "two",
      ["large"],
      [{ objectFit: "cover", offsetX: 0, offsetY: 0, scale: 2 }]
    );

    await renderer.holdImagesFor([whole], photos, COLLAGE_LAYOUTS);
    await renderer.holdImagesFor([whole, zoomed], photos, COLLAGE_LAYOUTS);
    await renderer.holdImagesFor([zoomed], photos, COLLAGE_LAYOUTS);

    expect(decoded).toHaveLength(2);
  });
});
