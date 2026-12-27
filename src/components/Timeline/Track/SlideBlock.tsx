import type { PointerEvent as ReactPointerEvent } from "react";

import { cn } from "@mariusc23/recipes/utils";
import { Film } from "lucide-react";
import { memo } from "react";

import type { Photo, Slide } from "@/types";

import { transitionLabel } from "@/components/Editor/transitions";
import { COLLAGE_LAYOUTS } from "@/data/layouts";

import { frameToX } from "./trackGeometry";

export interface SlideBlockProps {
  aspect: number;
  backgroundColor: string;
  captionColor: string;
  dropSlotIndex: null | number;
  height: number;
  index: number;
  isClip: boolean;
  isCurrent: boolean;
  isDragging: boolean;
  isSelected: boolean;
  left: number;
  onDragEnd: () => void;
  onDragStart: (slideId: string, event: React.DragEvent) => void;
  onResizeStart: (slideId: string, event: ReactPointerEvent) => void;
  onSelect: (slideId: string, event: React.MouseEvent) => void;
  photos: Record<string, Photo>;
  pixelsPerSecond: number;
  slide: Slide;
  slideCount: number;
  transitionFrames: number;
}

function isTitleSlide(slide: Slide): boolean {
  return slide.layoutId === "title" || slide.photoIds.every((id) => !id);
}

export const SlideBlock = memo(function SlideBlock({
  aspect,
  backgroundColor,
  captionColor,
  dropSlotIndex,
  height,
  index,
  isClip,
  isCurrent,
  isDragging,
  isSelected,
  left,
  onDragEnd,
  onDragStart,
  onResizeStart,
  onSelect,
  photos,
  pixelsPerSecond,
  slide,
  slideCount,
  transitionFrames,
}: SlideBlockProps) {
  const width = Math.max(2, frameToX(slide.duration, pixelsPerSecond) - 2);
  const transitionWidth = frameToX(transitionFrames, pixelsPerSecond);
  const seconds = (slide.duration / 30).toFixed(1);
  const isTitle = isTitleSlide(slide);
  const showTransition =
    transitionFrames > 0 && slide.transition.type !== "none";

  return (
    <div
      aria-current={isCurrent || undefined}
      aria-label={`Slide ${index + 1}, ${seconds} seconds`}
      aria-posinset={index + 1}
      aria-selected={isSelected}
      aria-setsize={slideCount}
      className={cn(
        "bg-muted absolute top-1.5 cursor-grab overflow-hidden rounded-md text-[10px] ring-1 ring-black/10 transition-[opacity,box-shadow] select-none active:cursor-grabbing dark:ring-white/10",
        isSelected && "ring-primary/70 ring-2",
        isCurrent && "ring-primary z-10 shadow-md ring-2",
        isDragging && "opacity-40",
        dropSlotIndex !== null && "ring-primary z-10 ring-2"
      )}
      data-slide-block
      data-slide-id={slide.id}
      draggable
      onClick={(event) => onSelect(slide.id, event)}
      onDragEnd={onDragEnd}
      onDragStart={(event) => onDragStart(slide.id, event)}
      onPointerDown={(event) => event.stopPropagation()}
      role="option"
      style={{ height: height - 12, left, width }}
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
          dropSlotIndex={dropSlotIndex}
          height={height - 12}
          photos={photos}
          slide={slide}
        />
      )}

      <span className="absolute top-1 left-1 rounded-sm bg-black/60 px-1 font-medium text-white tabular-nums">
        {index + 1}
      </span>
      <span className="absolute right-2 bottom-1 flex items-center gap-0.5 rounded-sm bg-black/60 px-1 text-white tabular-nums">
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
          title={`${transitionLabel(slide.transition.type)} transition`}
        />
      )}

      <div
        aria-label={`Change length of slide ${index + 1}`}
        className="hover:bg-primary/70 absolute top-0 right-0 bottom-0 z-10 w-1.5 cursor-ew-resize"
        draggable={false}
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
  dropSlotIndex,
  height,
  photos,
  slide,
}: {
  aspect: number;
  backgroundColor: string;
  dropSlotIndex: null | number;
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
            data-slot-index={slotIndex}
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
                className={cn(
                  "h-full w-full object-cover",
                  slide.blurred && "scale-110 blur-[2px] brightness-75"
                )}
                draggable={false}
                src={photo.thumbnail}
              />
            )}
          </div>
        );
      })}
      {dropSlotIndex !== null && layout.slots[dropSlotIndex] && (
        <div
          aria-hidden
          className="bg-primary/45 ring-primary pointer-events-none absolute ring-2 ring-inset"
          style={{
            height: `${layout.slots[dropSlotIndex].height}%`,
            left: `${layout.slots[dropSlotIndex].x}%`,
            top: `${layout.slots[dropSlotIndex].y}%`,
            width: `${layout.slots[dropSlotIndex].width}%`,
            zIndex: 20,
          }}
        />
      )}
      {slide.blurred && slide.caption?.text && (
        <div className="absolute inset-0 flex items-center justify-center px-1 text-center leading-tight text-white">
          <span className="line-clamp-2">{slide.caption.text}</span>
        </div>
      )}
    </div>
  );
}
