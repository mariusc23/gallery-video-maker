import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import { beforeAll, describe, expect, it } from "vitest";

import type { AudioTrack, Photo, Slide } from "@/types";

import { CAPTION_FONTS } from "@/data/captionFonts";
import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { makeAudioTrack } from "@/test/fixtures";
import {
  comparePixels,
  luminanceSpread,
  makeTestPhoto,
} from "@/test/renderParity";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import type { ExportOptions } from "./types";

import { CanvasRenderer } from "./CanvasRenderer";
import { WorkerExporter } from "./WorkerExporter";

const OPTIONS: ExportOptions = {
  aspectRatio: "16:9",
  fps: 24,
  resolution: "720p",
  settings: { ...DEFAULT_PROJECT_SETTINGS, backdrop: "blur" },
};
const FRAMES = 48;
const SLIDE_FRAMES = 24;
const WIDTH = 1280;
const HEIGHT = 720;

let photos: Record<string, Photo>;
let slides: Slide[];

beforeAll(async () => {
  photos = {
    portrait: await makeTestPhoto("portrait", 300, 480),
    wide: await makeTestPhoto("wide", 640, 360),
  };
  slides = [
    {
      caption: { position: "bottom", text: "Summer at the lake" },
      duration: 30,
      id: "first",
      layoutId: "single",
      photoIds: ["portrait"],
      slotCrops: [{ objectFit: "contain", offsetX: 0, offsetY: 0 }],
      transition: { duration: 6, type: "blur" },
    },
    {
      duration: 30,
      id: "second",
      layoutId: "single",
      photoIds: ["wide"],
      slotCrops: [{ objectFit: "cover", offsetX: 0, offsetY: 0 }],
      transition: { duration: 6, type: "fade" },
    },
  ];
});

// The caption covers too few pixels to change a comparison of the whole frame.
function captionBand(image: ImageData): ImageData {
  const top = Math.round(image.height * 0.75);
  return new ImageData(
    image.data.slice(top * image.width * 4),
    image.width,
    image.height - top
  );
}

async function decodedFrame(file: Blob, frame: number): Promise<ImageData> {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const track = await input.getPrimaryVideoTrack();
    const wrapped = await new CanvasSink(track!).getCanvas(
      (frame + 0.5) / OPTIONS.fps
    );
    const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(wrapped!.canvas, 0, 0);
    return ctx.getImageData(0, 0, WIDTH, HEIGHT);
  } finally {
    input.dispose();
  }
}

async function fileHandle(name: string): Promise<FileSystemFileHandle> {
  const root = await navigator.storage.getDirectory();
  return root.getFileHandle(name, { create: true });
}

async function mainThreadFrame(slide: Slide, frame: number) {
  const renderer = new CanvasRenderer(WIDTH, HEIGHT, OPTIONS.settings);
  await renderer.holdImagesFor([slide], photos, COLLAGE_LAYOUTS);
  renderer.renderSlide(slide, photos, COLLAGE_LAYOUTS, {
    frame,
    frames: SLIDE_FRAMES,
  });
  return renderer.getContext().getImageData(0, 0, WIDTH, HEIGHT);
}

function toneTrack(seconds: number): AudioTrack {
  const sampleRate = 48_000;
  const samples = seconds * sampleRate;
  const view = new DataView(new ArrayBuffer(44 + samples * 2));
  const text = (offset: number, value: string) =>
    [...value].forEach((char, i) =>
      view.setUint8(offset + i, char.charCodeAt(0))
    );
  text(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i++) {
    const value = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 8000;
    view.setInt16(44 + i * 2, value, true);
  }
  return makeAudioTrack("tone", seconds, {
    file: new File([view.buffer], "tone.wav", { type: "audio/wav" }),
  });
}

describe("an export in the worker", () => {
  it("returns a video with every frame and the sound", async () => {
    const exporter = await WorkerExporter.create({
      ...OPTIONS,
      audioTracks: [toneTrack(3)],
    });
    const statuses = new Set<string>();

    const video = await exporter!.export(
      slides,
      photos,
      COLLAGE_LAYOUTS,
      (progress) => statuses.add(progress.status)
    );

    expect(video).toBeInstanceOf(Blob);
    expect([...statuses]).toEqual([
      "preparing",
      "rendering",
      "encoding",
      "complete",
    ]);
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(video as Blob),
    });
    const track = await input.getPrimaryVideoTrack();
    expect((await track!.computePacketStats()).packetCount).toBe(FRAMES);
    expect(await input.computeDuration()).toBeCloseTo(FRAMES / OPTIONS.fps, 1);
    expect(await input.getPrimaryAudioTrack()).not.toBeNull();
    input.dispose();
  });

  it("draws the frames that the page draws", async () => {
    const exporter = await WorkerExporter.create(OPTIONS);

    const video = await exporter!.export(
      slides,
      photos,
      COLLAGE_LAYOUTS,
      () => {}
    );

    const exported = await decodedFrame(video as Blob, 10);
    const expected = await mainThreadFrame(slides[0], 10);
    expect(luminanceSpread(exported)).toBeGreaterThan(10);
    for (const [a, b] of [
      [exported, expected],
      [captionBand(exported), captionBand(expected)],
    ]) {
      const difference = comparePixels(a, b);
      expect(difference.differentPixels).toBeLessThan(0.01);
      expect(difference.meanDifference).toBeLessThan(4);
    }
  });

  it("picks the caption fonts that the page picks", async () => {
    const fonts = CAPTION_FONTS.map(({ family }) => `600 48px ${family}`);
    const sample = "Summer at the lake, 1984!";
    const ctx = new OffscreenCanvas(1, 1).getContext("2d")!;
    const inPage = fonts.map((font) => {
      ctx.font = font;
      return ctx.measureText(sample).width;
    });

    const worker = new Worker(
      new URL("../test/measureText.worker.ts", import.meta.url),
      { type: "module" }
    );
    const inWorker = await new Promise<number[]>((resolve) => {
      worker.onmessage = (event: MessageEvent<number[]>) => resolve(event.data);
      worker.postMessage({ fonts, sample });
    });
    worker.terminate();

    expect(inWorker).toEqual(inPage);
  });
});

describe("an export that downloads", () => {
  it("writes the video to the private file system and keeps only the last one", async () => {
    const exporter = await WorkerExporter.create(OPTIONS);

    await exporter!.export(slides, photos, COLLAGE_LAYOUTS, () => {});
    const video = await exporter!.export(
      slides,
      photos,
      COLLAGE_LAYOUTS,
      () => {}
    );

    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle("exports");
    const sizes: number[] = [];
    for await (const entry of dir.values()) {
      sizes.push((await (entry as FileSystemFileHandle).getFile()).size);
    }
    expect(sizes).toEqual([(video as Blob).size]);
    expect((video as Blob).type).toMatch(/^video\/(mp4|webm)$/);
  });
});

describe("an export to a file the person picked", () => {
  it("streams a video that plays to the end", async () => {
    const exporter = await WorkerExporter.create({
      ...OPTIONS,
      audioTracks: [toneTrack(3)],
    });
    const handle = await fileHandle("streamed");

    const saved = await exporter!.export(
      slides,
      photos,
      COLLAGE_LAYOUTS,
      () => {},
      handle
    );

    const file = await handle.getFile();
    expect(saved).toEqual({ name: "streamed", size: file.size });
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(file),
    });
    const track = await input.getPrimaryVideoTrack();
    expect((await track!.computePacketStats()).packetCount).toBe(FRAMES);
    expect(await input.computeDuration()).toBeCloseTo(FRAMES / OPTIONS.fps, 1);
    expect(await input.getPrimaryAudioTrack()).not.toBeNull();
    input.dispose();
  });

  it("keeps the old file when the export stops", async () => {
    const handle = await fileHandle("cancelled");
    const writable = await handle.createWritable();
    await writable.write("earlier export");
    await writable.close();
    const exporter = await WorkerExporter.create(OPTIONS);

    const exported = exporter!.export(
      slides,
      photos,
      COLLAGE_LAYOUTS,
      (progress) => {
        if (progress.status === "rendering") exporter!.cancel();
      },
      handle
    );

    await expect(exported).rejects.toThrow("Export cancelled");
    expect(await (await handle.getFile()).text()).toBe("earlier export");
  });
});
