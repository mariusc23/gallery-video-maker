import { useLayoutEffect, useRef } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";

import type { Slide } from "@/types";

import { useGalleryStore } from "@/store/useGalleryStore";
import { drawSlideCaption } from "@/utils/drawCaption";

interface CaptionOverlayProps {
  slide: Slide;
}

// Draws on a canvas at composition size with the same code as the export, so
// the preview wraps and places text exactly as the exported video does.
export const CaptionOverlay: React.FC<CaptionOverlayProps> = ({ slide }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame();
  const { height, width } = useVideoConfig();
  const settings = useGalleryStore((state) => state.settings);
  const isPlaying = useGalleryStore((state) => state.isPlaying);

  useLayoutEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    // A paused preview usually sits on the first frame of a slide, where the
    // fade-in would hide the caption that is being edited.
    const time = isPlaying
      ? { frame, frames: slide.duration }
      : { frame: slide.duration, frames: slide.duration };
    drawSlideCaption(ctx, slide, settings, { height, width }, time);
  }, [frame, height, isPlaying, settings, slide, width]);

  if (!slide.caption) return null;

  return (
    <canvas
      height={height}
      ref={canvasRef}
      style={{
        height: "100%",
        inset: 0,
        pointerEvents: "none",
        position: "absolute",
        width: "100%",
        zIndex: 1000,
      }}
      width={width}
    />
  );
};
