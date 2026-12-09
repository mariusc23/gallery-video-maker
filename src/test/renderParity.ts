import { Thumbnail } from "@remotion/player";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { page } from "vitest/browser";

import type { AudioTrack, Photo, ProjectSettings, Slide } from "@/types";

import { beatPulseScale, sortedTimelineBeats } from "@/audio/beatPulse";
import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { CanvasRenderer } from "@/export/CanvasRenderer";
import { VideoComposition } from "@/remotion/VideoComposition";
import { replaceDocument } from "@/store/history";

export interface PixelDifference {
  differentPixels: number; // fraction of pixels with a channel off by more than the tolerance
  meanDifference: number; // mean absolute channel difference, 0-255
}

export interface SceneInput {
  audioTracks?: AudioTrack[];
  frame: number;
  photos: Record<string, Photo>;
  settings: ProjectSettings;
  size: ScenePixels;
  slide: Slide;
}

export interface ScenePixels {
  height: number;
  width: number;
}

const PIXEL_TOLERANCE = 48;

export function comparePixels(a: ImageData, b: ImageData): PixelDifference {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(
      `Sizes differ: ${a.width}×${a.height} and ${b.width}×${b.height}`
    );
  }
  let total = 0;
  let different = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    let worst = 0;
    for (let channel = 0; channel < 3; channel++) {
      const difference = Math.abs(a.data[i + channel] - b.data[i + channel]);
      total += difference;
      worst = Math.max(worst, difference);
    }
    if (worst > PIXEL_TOLERANCE) different++;
  }
  const pixels = a.width * a.height;
  return {
    differentPixels: different / pixels,
    meanDifference: total / (pixels * 3),
  };
}

export async function exportPixels({
  audioTracks = [],
  frame,
  photos,
  settings,
  size,
  slide,
}: SceneInput): Promise<ImageData> {
  const renderer = new CanvasRenderer(size.width, size.height, settings);
  await renderer.holdImagesFor([slide], photos, COLLAGE_LAYOUTS);
  renderer.renderSlide(slide, photos, COLLAGE_LAYOUTS, {
    frame,
    frames: slide.duration,
  });
  renderer.zoomFrame(
    beatPulseScale(
      frame / 30,
      sortedTimelineBeats(audioTracks),
      settings.beatPulse
    )
  );
  return renderer.getContext().getImageData(0, 0, size.width, size.height);
}

// Standard deviation of luminance, 0-255. A frame of one flat color gives 0.
export function luminanceSpread(image: ImageData): number {
  let sum = 0;
  let sumOfSquares = 0;
  const pixels = image.width * image.height;
  for (let i = 0; i < image.data.length; i += 4) {
    const luminance =
      0.2126 * image.data[i] +
      0.7152 * image.data[i + 1] +
      0.0722 * image.data[i + 2];
    sum += luminance;
    sumOfSquares += luminance * luminance;
  }
  const mean = sum / pixels;
  return Math.sqrt(Math.max(0, sumOfSquares / pixels - mean * mean));
}

// A test image that looks different when it is mirrored, turned or moved:
// four colored quarters, a gradient and a dark mark near the top-left corner.
export async function makeTestPhoto(
  id: string,
  width: number,
  height: number
): Promise<Photo> {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  const colors = ["#e11d48", "#2563eb", "#16a34a", "#f59e0b"];
  colors.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      (index % 2) * (width / 2),
      Math.floor(index / 2) * (height / 2),
      width / 2,
      height / 2
    );
  });
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "rgba(255, 255, 255, 0.6)");
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#111111";
  ctx.fillRect(width * 0.1, height * 0.1, width * 0.15, height * 0.1);
  const blob = await canvas.convertToBlob({ type: "image/png" });
  const url = URL.createObjectURL(blob);
  return {
    aspectRatio: width / height,
    file: new File([blob], `${id}.png`, { type: "image/png" }),
    height,
    id,
    kind: "image",
    thumbnail: url,
    url,
    width,
  };
}

export async function previewPixels({
  audioTracks = [],
  frame,
  photos,
  settings,
  size,
  slide,
}: SceneInput): Promise<ImageData> {
  replaceDocument({ audioTracks, photos, settings, slides: [slide] });
  const host = document.createElement("div");
  Object.assign(host.style, {
    height: `${size.height}px`,
    left: "0",
    position: "fixed",
    top: "0",
    width: `${size.width}px`,
  });
  document.body.append(host);
  const root = createRoot(host);
  try {
    root.render(
      createElement(Thumbnail, {
        component: VideoComposition,
        compositionHeight: size.height,
        compositionWidth: size.width,
        durationInFrames: slide.duration,
        fps: 30,
        frameToDisplay: frame,
        style: { height: size.height, width: size.width },
      })
    );
    await settle(host);
    const base64 = await page.screenshot({ element: host, save: false });
    return await decodePng(base64, size);
  } finally {
    root.unmount();
    host.remove();
  }
}

async function decodePng(base64: string, size: ScenePixels) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const bitmap = await createImageBitmap(
    new Blob([bytes], { type: "image/png" })
  );
  const canvas = new OffscreenCanvas(size.width, size.height);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0);
  return ctx.getImageData(0, 0, size.width, size.height);
}

async function nextFrame(): Promise<void> {
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

async function settle(host: HTMLElement): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt++) {
    await nextFrame();
    const images = [...host.querySelectorAll("img")];
    const ready =
      images.length > 0 &&
      images.every((image) => image.complete && image.naturalWidth > 0);
    if (ready || (attempt > 10 && images.length === 0)) break;
  }
  await Promise.all(
    [...host.querySelectorAll("img")].map((image) => image.decode())
  );
  for (let attempt = 0; attempt < 200; attempt++) {
    if (!host.querySelector("canvas[data-backdrop='pending']")) break;
    await nextFrame();
  }
  await nextFrame();
  await nextFrame();
}
