import { useLayoutEffect, useRef } from "react";

import type { Photo } from "@/types";
import type { Size } from "@/utils/framing";

import { renderBackdrop } from "@/utils/drawBackdrop";

interface SlotBackdropProps {
  photo: Photo;
  size: Size;
}

const images = new Map<string, Promise<HTMLImageElement>>();

// Draws with the same code as the export, which also blurs the thumbnail of
// a video rather than its current frame.
export const SlotBackdrop: React.FC<SlotBackdropProps> = ({ photo, size }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const url = photo.kind === "video" ? photo.thumbnail : photo.url;
  const { height, width } = size;

  useLayoutEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.dataset.backdrop = "pending";
    loadImage(url).then(
      (image) => {
        if (cancelled) return;
        const backdrop = renderBackdrop(image, { height, width });
        canvas.width = backdrop.width;
        canvas.height = backdrop.height;
        canvas.getContext("2d")!.drawImage(backdrop, 0, 0);
        canvas.dataset.backdrop = "ready";
      },
      () => {
        canvas.dataset.backdrop = "failed";
      }
    );
    return () => {
      cancelled = true;
    };
  }, [height, url, width]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        height: "100%",
        inset: 0,
        position: "absolute",
        width: "100%",
      }}
    />
  );
};

function loadImage(url: string): Promise<HTMLImageElement> {
  let image = images.get(url);
  if (!image) {
    image = new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error(`Could not load ${url}`));
      element.src = url;
    });
    images.set(url, image);
  }
  return image;
}
