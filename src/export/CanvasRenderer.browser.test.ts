import { describe, expect, it } from "vitest";

import type { Photo, Slide } from "@/types";

import { makeTestPhoto } from "@/test/renderParity";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import { CanvasRenderer } from "./CanvasRenderer";
import { offscreenSurface, type RenderSurface } from "./renderSurface";

function slide(id: string, photoIds: string[]): Slide {
  return {
    duration: 30,
    id,
    layoutId: "single",
    photoIds,
    transition: { duration: 6, type: "fade" },
  };
}

describe("a renderer that holds the photos of some slides", () => {
  it("decodes only their photos and closes the photos of other slides", async () => {
    const photos: Record<string, Photo> = {
      first: await makeTestPhoto("first", 40, 30),
      second: await makeTestPhoto("second", 40, 30),
      third: await makeTestPhoto("third", 40, 30),
      unused: await makeTestPhoto("unused", 40, 30),
    };
    const decoded = new Map<string, ImageBitmap>();
    const surface: RenderSurface = {
      createCanvas: offscreenSurface.createCanvas,
      loadImage: async (photo) => {
        const image = (await offscreenSurface.loadImage(photo)) as ImageBitmap;
        decoded.set(photo.id, image);
        return image;
      },
    };
    const renderer = new CanvasRenderer(
      64,
      36,
      DEFAULT_PROJECT_SETTINGS,
      surface
    );

    await renderer.holdImagesFor(
      [slide("one", ["first"]), slide("two", ["second"])],
      photos
    );
    await renderer.holdImagesFor(
      [slide("two", ["second"]), slide("three", ["third"])],
      photos
    );

    expect([...decoded.keys()]).toEqual(["first", "second", "third"]);
    expect(decoded.get("first")!.width).toBe(0);
    expect(decoded.get("second")!.width).toBe(40);
    expect(decoded.get("third")!.width).toBe(40);
  });
});
