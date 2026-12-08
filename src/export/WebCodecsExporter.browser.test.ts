import { ALL_FORMATS, BlobSource, Input } from "mediabunny";
import { beforeAll, describe, expect, it } from "vitest";

import type { AudioTrack, Photo, Slide } from "@/types";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { makeAudioTrack } from "@/test/fixtures";
import { makeTestPhoto } from "@/test/renderParity";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import type { ExportOptions } from "./types";

import { WebCodecsExporter } from "./WebCodecsExporter";

const OPTIONS: ExportOptions = {
  aspectRatio: "16:9",
  fps: 24,
  resolution: "720p",
  settings: DEFAULT_PROJECT_SETTINGS,
};
const FRAMES = 48;

let photos: Record<string, Photo>;
let slides: Slide[];

beforeAll(async () => {
  photos = {
    portrait: await makeTestPhoto("portrait", 300, 480),
    wide: await makeTestPhoto("wide", 640, 360),
  };
  slides = ["wide", "portrait"].map((photoId) => ({
    duration: 30,
    id: photoId,
    layoutId: "single",
    photoIds: [photoId],
    slotCrops: [{ objectFit: "cover", offsetX: 0, offsetY: 0 }],
    transition: { duration: 6, type: "fade" },
  }));
});

async function fileHandle(name: string): Promise<FileSystemFileHandle> {
  const root = await navigator.storage.getDirectory();
  return root.getFileHandle(name, { create: true });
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

describe("an export to a file the person picked", () => {
  it("streams a video that plays to the end", async () => {
    const exporter = await WebCodecsExporter.create({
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
    const stats = await track!.computePacketStats();
    expect(stats.packetCount).toBe(FRAMES);
    expect(await input.computeDuration()).toBeCloseTo(FRAMES / OPTIONS.fps, 1);
    expect(await input.getPrimaryAudioTrack()).not.toBeNull();
    input.dispose();
  });

  it("keeps the old file when the export stops", async () => {
    const handle = await fileHandle("cancelled");
    const writable = await handle.createWritable();
    await writable.write("earlier export");
    await writable.close();
    const exporter = await WebCodecsExporter.create(OPTIONS);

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
