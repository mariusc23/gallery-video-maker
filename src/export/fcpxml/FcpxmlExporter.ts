import { strToU8, Zip, ZipDeflate, ZipPassThrough } from "fflate";

import type { CollageLayout, Photo, Slide } from "@/types";
import type { MeasureText } from "@/utils/captionLayout";

import { sortedTimelineBeats } from "@/audio/beatPulse";
import { renderBackdrop } from "@/utils/drawBackdrop";

import type { ExportOptions, ExportProgress } from "../types";

import { resolutionFor } from "../types";
import {
  buildFcpxmlProject,
  type FcpxmlMediaFile,
  type FcpxmlMusic,
  type PixelRect,
} from "./buildFcpxmlProject";
import {
  type FinalCutAudio,
  readFinalCutAudio,
  readFinalCutClip,
} from "./finalCutMedia";

const BUNDLE_NAME = "Gallery Video";
const CROP_JPEG_QUALITY = 0.95;

export class FcpxmlExporter {
  private abortController: AbortController | null = null;
  private options: ExportOptions;

  constructor(options: ExportOptions) {
    this.options = options;
  }

  cancel(): void {
    this.abortController?.abort();
  }

  async export(
    slides: Slide[],
    photos: Record<string, Photo>,
    layouts: CollageLayout[],
    onProgress: (progress: ExportProgress) => void
  ): Promise<Blob> {
    this.abortController = new AbortController();
    const { signal } = this.abortController;
    const { height, width } = resolutionFor(
      this.options.resolution,
      this.options.aspectRatio
    );

    const musicData = new Map<string, FinalCutAudio>();
    for (const track of this.options.audioTracks ?? []) {
      if (signal.aborted) throw new Error("Export cancelled");
      musicData.set(track.id, await readFinalCutAudio(track.file));
    }
    const music = (this.options.audioTracks ?? []).map((track): FcpxmlMusic => {
      const { audioChannels, audioRate, extension } = musicData.get(track.id)!;
      return { audioChannels, audioRate, extension, track };
    });

    const { omitFinalCutPulse, settings } = this.options;
    const project = buildFcpxmlProject({
      backgroundColor: settings?.backgroundColor,
      beatPulse: {
        beats: sortedTimelineBeats(this.options.audioTracks ?? []),
        strength: omitFinalCutPulse ? 0 : (settings?.beatPulse ?? 0),
      },
      captionStyle: settings?.captionStyle,
      fps: this.options.fps,
      height,
      layouts,
      look: settings,
      measureText: canvasMeasure(),
      music,
      name: BUNDLE_NAME,
      photos,
      slides,
      width,
    });

    const total = project.mediaFiles.length;
    const report = (current: number, status: ExportProgress["status"]) =>
      onProgress({
        currentFrame: current,
        estimatedTimeRemaining: null,
        percentage: total === 0 ? 100 : (current / total) * 100,
        status,
        totalFrames: total,
      });

    report(0, "rendering");

    const root = `${BUNDLE_NAME}.fcpxmld`;
    const entries: { data: Uint8Array; path: string }[] = [];
    for (const [index, media] of project.mediaFiles.entries()) {
      if (signal.aborted) throw new Error("Export cancelled");
      entries.push({
        data: await readMedia(media, photos[media.photoId]),
        path: `${root}/Media/${media.fileName}`,
      });
      report(index + 1, "rendering");
    }
    for (const { fileName, trackId } of project.musicFiles) {
      entries.push({
        data: musicData.get(trackId)!.data,
        path: `${root}/Media/${fileName}`,
      });
    }

    report(total, "encoding");
    const blob = await zipEntries(project.xml, `${root}/Info.fcpxml`, entries);
    report(total, "complete");
    return blob;
  }
}

async function backdropToJpeg(
  media: FcpxmlMediaFile,
  photo: Photo
): Promise<Uint8Array> {
  const img = new Image();
  img.src = photo.kind === "video" ? photo.thumbnail : photo.url;
  await img.decode();
  const canvas = renderBackdrop(img, media);
  return canvasBytes(canvas, "image/jpeg", CROP_JPEG_QUALITY);
}

async function canvasBytes(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number
): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type, quality)
  );
  if (!blob) throw new Error(`Failed to encode a ${type} image`);
  return new Uint8Array(await blob.arrayBuffer());
}

function canvasMeasure(): MeasureText {
  const ctx = document.createElement("canvas").getContext("2d")!;
  return (text, font) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };
}

async function cropToJpeg(url: string, crop: PixelRect): Promise<Uint8Array> {
  const img = new Image();
  img.src = url;
  await img.decode();

  const canvas = document.createElement("canvas");
  canvas.width = crop.width;
  canvas.height = crop.height;
  canvas
    .getContext("2d")!
    .drawImage(
      img,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      crop.width,
      crop.height
    );
  return canvasBytes(canvas, "image/jpeg", CROP_JPEG_QUALITY);
}

async function fillToPng(media: FcpxmlMediaFile): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = media.width;
  canvas.height = media.height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = media.fill!;
  ctx.fillRect(0, 0, media.width, media.height);
  if (media.holes) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000000";
    for (const { radius, rect } of media.holes) {
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, radius);
      ctx.fill();
    }
  }
  return canvasBytes(canvas, "image/png");
}

async function frameToJpeg(photo: Photo, time: number): Promise<Uint8Array> {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } =
    await import("mediabunny");
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(photo.file),
  });
  try {
    const track = await input.getPrimaryVideoTrack();
    const frame = track && (await new CanvasSink(track).getCanvas(time));
    if (!frame) throw new Error(`Could not read a frame of ${photo.file.name}`);
    const canvas = document.createElement("canvas");
    canvas.width = frame.canvas.width;
    canvas.height = frame.canvas.height;
    canvas.getContext("2d")!.drawImage(frame.canvas, 0, 0);
    return canvasBytes(canvas, "image/jpeg", CROP_JPEG_QUALITY);
  } finally {
    input.dispose();
  }
}

async function readMedia(
  media: FcpxmlMediaFile,
  photo: Photo
): Promise<Uint8Array> {
  if (media.fill) return fillToPng(media);
  if (media.backdrop) return backdropToJpeg(media, photo);
  if (media.frameTime !== null) return frameToJpeg(photo, media.frameTime);
  if (media.kind === "video")
    return readFinalCutClip(photo.file, media.fileName);
  if (media.crop) return cropToJpeg(photo.url, media.crop);
  const response = await fetch(photo.url);
  return new Uint8Array(await response.arrayBuffer());
}

function zipEntries(
  xml: string,
  xmlPath: string,
  entries: { data: Uint8Array; path: string }[]
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    const zip = new Zip((err, chunk, final) => {
      if (err) {
        reject(err);
        return;
      }
      chunks.push(chunk);
      if (final) {
        resolve(
          new Blob(
            chunks.map((c) => new Uint8Array(c)),
            { type: "application/zip" }
          )
        );
      }
    });

    const info = new ZipDeflate(xmlPath, { level: 6 });
    zip.add(info);
    info.push(strToU8(xml), true);

    for (const { data, path } of entries) {
      const file = new ZipPassThrough(path);
      zip.add(file);
      file.push(data, true);
    }
    zip.end();
  });
}
