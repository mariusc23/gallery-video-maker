import type { Photo } from "@/types";

import { readImageCaptureMetadata } from "./captureMetadata";
import { faceCenterOf } from "./faces";
import { differenceHash, laplacianVariance, rgbaToGray } from "./imageAnalysis";
import { type PhotoMetadata } from "./photoMetadata";
import { probeVideo } from "./videoUtils";

type AnalysisSource = HTMLCanvasElement | HTMLImageElement | OffscreenCanvas;

// Large enough for blur to show in the sharpness score, small enough to read
// back quickly.
const ANALYSIS_SIZE = 256;

export async function analyzeExistingPhoto(
  photo: Photo
): Promise<PhotoMetadata> {
  if (photo.kind === "video") {
    const { capture, firstFrame, height, width } = await probeVideo(photo.file);
    return { ...capture, ...(await analyzeVisual(firstFrame, width, height)) };
  }
  const [image, capture] = await Promise.all([
    loadImage(photo.url),
    readImageCaptureMetadata(photo.file),
  ]);
  return {
    ...capture,
    ...(await analyzeVisual(image, image.width, image.height)),
  };
}

export async function analyzeVisual(
  source: AnalysisSource,
  width: number,
  height: number
): Promise<PhotoMetadata> {
  const { detectFaces } = await import("./faceDetection");
  const faces = await detectFaces(source);
  return {
    faceCenter: faces ? faceCenterOf(faces) : undefined,
    faces,
    ...measurePixels(source, width, height),
  };
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function measurePixels(
  source: AnalysisSource,
  width: number,
  height: number
): Pick<PhotoMetadata, "hash" | "sharpness"> {
  try {
    const scale = Math.min(1, ANALYSIS_SIZE / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return {};
    ctx.drawImage(source, 0, 0, w, h);
    const gray = rgbaToGray(ctx.getImageData(0, 0, w, h).data, w, h);
    return { hash: differenceHash(gray), sharpness: laplacianVariance(gray) };
  } catch (error) {
    console.warn("Could not measure the photo:", error);
    return {};
  }
}
