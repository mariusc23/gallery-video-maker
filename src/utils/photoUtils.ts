import type { Photo } from "@/types";

import { readImageCaptureMetadata } from "./captureMetadata";
import { analyzeVisual, loadImage } from "./photoAnalysis";
import { isVideoFile, probeVideo } from "./videoUtils";

/**
 * Chunk an array into smaller arrays of specified size
 * @param array - The array to chunk
 * @param size - The size of each chunk
 * @returns Array of chunks
 */
export function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

export async function createPhotoFromFile(file: File): Promise<Photo> {
  return isVideoFile(file)
    ? createVideoFromFile(file)
    : createImageFromFile(file);
}

/**
 * Generate a unique ID for photos and slides
 */
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

export function revokePhotoUrls(photos: Photo[]): void {
  photos.forEach((photo) => {
    URL.revokeObjectURL(photo.url);
  });
}

async function createImageFromFile(file: File): Promise<Photo> {
  const id = generateId();
  const url = URL.createObjectURL(file);

  try {
    const [img, capture] = await Promise.all([
      loadImage(url),
      readImageCaptureMetadata(file),
    ]);
    const analysis = await analyzeVisual(img, img.width, img.height);

    return {
      ...analysis,
      aspectRatio: img.width / img.height,
      file,
      height: img.height,
      id,
      kind: "image",
      location: capture.location,
      takenAt: capture.takenAt ?? file.lastModified,
      thumbnail: createThumbnail(img, img.width, img.height),
      url,
      width: img.width,
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function createThumbnail(
  source: CanvasImageSource,
  width: number,
  height: number,
  maxSize = 200
): string {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Failed to get canvas context");

  const scale = Math.min(maxSize / width, maxSize / height);
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

async function createVideoFromFile(file: File): Promise<Photo> {
  const { capture, firstFrame, height, info, width } = await probeVideo(file);
  const analysis = await analyzeVisual(firstFrame, width, height);

  return {
    ...analysis,
    aspectRatio: width / height,
    file,
    height,
    id: generateId(),
    kind: "video",
    location: capture.location,
    takenAt: capture.takenAt ?? file.lastModified,
    thumbnail: createThumbnail(firstFrame, width, height),
    url: URL.createObjectURL(file),
    video: info,
    width,
  };
}
