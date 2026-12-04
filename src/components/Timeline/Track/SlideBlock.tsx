import type { PointerEvent as ReactPointerEvent } from "react";

import { Film } from "lucide-react";
import { memo } from "react";

import type { Photo, Slide } from "@/types";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { cn } from "@/lib/utils";

import { frameToX } from "./trackGeometry";

export interface SlideBlockProps {
  aspect: number;
  backgroundColor: string;
  captionColor: string;
  height: number;
  index: number;
  isClip: boolean;
  isCurrent: boolean;
  isSelected: boolean;
  left: number;
  onResizeStart: (slideId: string, event: ReactPointerEvent) => void;
  onSelect: (slideId: string, event: React.MouseEvent) => void;
  photos: Record<string, Photo>;
  pixelsPerSecond: number;
  slide: Slide;
  transitionFrames: number;
}

function isTitleSlide(slide: Slide): boolean {
  return slide.layoutId === "title" || slide.photoIds.every((id) => !id);
}

export const SlideBlock = memo(function SlideBlock({
  aspect,
  backgroundColor,
  captionColor,
  height,
  index,
  isClip,
  isCurrent,
  isSelected,
  left,
  onResizeStart,
  onSelect,
  photos,
  pixelsPerSecond,
  slide,
  transitionFrames,
}: SlideBlockProps) {
  const width = Math.max(2, frameToX(slide.duration, pixelsPerSecond) - 1);
  const transitionWidth = frameToX(transitionFrames, pixelsPerSecond);
  const seconds = (slide.duration / 30).toFixed(1);
  const isTitle = isTitleSlide(slide);
  const showTransition =
    transitionFrames > 0 && slide.transition.type !== "none";

  return (
    <div
      className={cn(
        "bg-muted absolute top-1 overflow-hidden rounded-sm border text-[10px] select-none",
        isSelected && "border-primary",
        isCurrent && "ring-primary z-10 ring-2"
      )}
      data-slide-block
      onClick={(event) => onSelect(slide.id, event)}
      onPointerDown={(event) => event.stopPropagation()}
      style={{ height: height - 8, left, width }}
      title={`Slide ${index + 1} · ${seconds} s`}
    >
      {isTitle ? (
        <div
          className="flex h-full items-center justify-center px-1 text-center leading-tight"
          style={{ backgroundColor: slide.backgroundColor ?? backgroundColor }}
        >
          <span className="line-clamp-2" style={{ color: captionColor }}>
            {slide.caption?.text || "Title"}
          </span>
        </div>
      ) : (
        <SlideThumbnail
          aspect={aspect}
          backgroundColor={slide.backgroundColor ?? backgroundColor}
          height={height - 10}
          photos={photos}
          slide={slide}
        />
      )}

      <span className="absolute top-0.5 left-0.5 rounded-sm bg-black/60 px-1 text-white">
        {index + 1}
      </span>
      <span className="absolute right-1.5 bottom-0.5 flex items-center gap-0.5 rounded-sm bg-black/60 px-1 text-white">
        {isClip && <Film className="h-2.5 w-2.5" />}
        {seconds}s
      </span>

      {showTransition && (
        <div
          className="pointer-events-none absolute top-0 right-0 bottom-0 border-l border-white/60"
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, rgba(255,255,255,0.45) 0 3px, transparent 3px 7px)",
            width: transitionWidth,
          }}
          title={`${slide.transition.type} transition`}
        />
      )}

      <div
        aria-label={`Change length of slide ${index + 1}`}
        className="hover:bg-primary/60 absolute top-0 right-0 bottom-0 w-1.5 cursor-ew-resize"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => onResizeStart(slide.id, event)}
        role="separator"
        title={
          isClip
            ? "Drag to trim the clip end. Hold Alt to turn off snapping."
            : "Drag to change the length. Hold Alt to turn off snapping."
        }
      />
    </div>
  );
});

function SlideThumbnail({
  aspect,
  backgroundColor,
  height,
  photos,
  slide,
}: {
  aspect: number;
  backgroundColor: string;
  height: number;
  photos: Record<string, Photo>;
  slide: Slide;
}) {
  const layout = COLLAGE_LAYOUTS.find((l) => l.id === slide.layoutId);
  if (!layout) return null;
  return (
    <div
      className="relative h-full shrink-0 overflow-hidden"
      style={{ backgroundColor, width: Math.round(height * aspect) }}
    >
      {layout.slots.map((slot, slotIndex) => {
        const photo = photos[slide.photoIds[slotIndex]];
        return (
          <div
            className="absolute overflow-hidden"
            key={slot.id}
            style={{
              height: `${slot.height}%`,
              left: `${slot.x}%`,
              top: `${slot.y}%`,
              width: `${slot.width}%`,
              zIndex: slot.zIndex,
            }}
          >
            {photo?.thumbnail && (
              <img
                alt=""
                className="h-full w-full object-cover"
                draggable={false}
                src={photo.thumbnail}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
