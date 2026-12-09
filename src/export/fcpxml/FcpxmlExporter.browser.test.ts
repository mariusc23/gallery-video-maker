import { unzipSync } from "fflate";
import { beforeAll, describe, expect, it } from "vitest";

import type { Photo, Slide } from "@/types";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { makeTestPhoto } from "@/test/renderParity";
import { scratchFileSizes } from "@/test/scratch";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import type { ExportOptions } from "../types";

import { FcpxmlExporter } from "./FcpxmlExporter";

const OPTIONS: ExportOptions = {
  aspectRatio: "16:9",
  fps: 30,
  resolution: "720p",
  settings: DEFAULT_PROJECT_SETTINGS,
};
const MEDIA = "Gallery Video.fcpxmld/Media/";

let photos: Record<string, Photo>;

beforeAll(async () => {
  photos = {
    tall: await makeTestPhoto("tall", 300, 480),
    taller: await makeTestPhoto("taller", 240, 480),
    wide: await makeTestPhoto("wide", 640, 360),
  };
});

function slide(id: string, photoId: string): Slide {
  return {
    duration: 60,
    id,
    layoutId: "single",
    photoIds: [photoId],
    transition: { duration: 0, type: "none" },
  };
}

describe("a Final Cut Pro bundle", () => {
  it("holds the original photos and keeps the crops it makes on disk", async () => {
    const bundle = await new FcpxmlExporter(OPTIONS).export(
      [slide("one", "wide"), slide("two", "tall")],
      photos,
      COLLAGE_LAYOUTS,
      () => {}
    );

    const files = unzipSync(new Uint8Array(await bundle.arrayBuffer()));
    expect(files["Gallery Video.fcpxmld/Info.fcpxml"]).toBeDefined();
    expect(files[`${MEDIA}wide.png`]).toEqual(
      new Uint8Array(await photos.wide.file.arrayBuffer())
    );
    const crop = files[`${MEDIA}tall-crop.jpg`];
    expect([...crop.subarray(0, 2)]).toEqual([0xff, 0xd8]);
    expect(await scratchFileSizes("final-cut-media")).toContain(crop.length);
  });

  it("removes the media it made when the export stops", async () => {
    const exporter = new FcpxmlExporter(OPTIONS);
    const before = await scratchFileSizes("final-cut-media");

    const bundle = exporter.export(
      [slide("one", "tall"), slide("two", "taller")],
      photos,
      COLLAGE_LAYOUTS,
      (progress) => {
        if (progress.currentFrame === 1) exporter.cancel();
      }
    );

    await expect(bundle).rejects.toThrow("Export cancelled");
    expect(await scratchFileSizes("final-cut-media")).toEqual(before);
  });
});
