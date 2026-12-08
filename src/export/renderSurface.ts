import type { Photo } from "@/types";

import {
  type CreateCanvas,
  createDomCanvas,
  createOffscreenCanvas,
} from "@/utils/canvas";

export type PhotoImage = HTMLImageElement | ImageBitmap;

// The renderer gets its canvases and images from here, so the same code draws
// in the page and in a worker, where there is no document.
export interface RenderSurface {
  createCanvas: CreateCanvas;
  loadImage(photo: Photo): Promise<PhotoImage>;
}

export const domSurface: RenderSurface = {
  createCanvas: createDomCanvas,
  loadImage: async (photo) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = imageUrl(photo);
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(new Error(`Failed to load image: ${photo.id}`));
    });
    return image;
  },
};

export const offscreenSurface: RenderSurface = {
  createCanvas: createOffscreenCanvas,
  loadImage: async (photo) => {
    try {
      const response = await fetch(imageUrl(photo));
      return await createImageBitmap(await response.blob());
    } catch {
      throw new Error(`Failed to load image: ${photo.id}`);
    }
  },
};

function imageUrl(photo: Photo): string {
  return photo.kind === "video" ? photo.thumbnail : photo.url;
}
