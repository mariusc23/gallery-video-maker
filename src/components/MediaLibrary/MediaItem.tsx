import { cn } from "@mariusc23/recipes/utils";
import { Check } from "lucide-react";
import { memo } from "react";

import type { Photo } from "@/types";

import { VideoBadge } from "./VideoBadge";

interface MediaItemProps {
  isSelected: boolean;
  isUsed: boolean;
  onDragStart: (photoId: string, event: React.DragEvent) => void;
  onToggle: (
    photoId: string,
    event: React.KeyboardEvent | React.MouseEvent
  ) => void;
  photo: Photo;
}

export const MediaItem = memo(function MediaItem({
  isSelected,
  isUsed,
  onDragStart,
  onToggle,
  photo,
}: MediaItemProps) {
  return (
    <div
      aria-checked={isSelected}
      aria-label={photo.file.name}
      className="group bg-muted focus-visible:ring-ring/40 relative aspect-square cursor-pointer overflow-hidden rounded-md outline-none select-none focus-visible:ring-3"
      draggable
      onClick={(event) => onToggle(photo.id, event)}
      onDragStart={(event) => onDragStart(photo.id, event)}
      onKeyDown={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          onToggle(photo.id, event);
        }
      }}
      role="checkbox"
      tabIndex={0}
      title={photo.file.name}
    >
      <img
        alt=""
        className={cn(
          "duration-slow h-full w-full object-cover transition-transform",
          isSelected ? "scale-[0.92] rounded-sm" : "group-hover:scale-[1.03]"
        )}
        draggable={false}
        src={photo.thumbnail}
      />
      <VideoBadge photo={photo} />
      {isUsed && (
        <span className="absolute right-1 bottom-1 rounded bg-black/60 px-1 py-px text-[9px] font-medium text-white">
          Used
        </span>
      )}
      <span
        className={cn(
          "absolute top-1 right-1 flex size-4.5 items-center justify-center rounded-full border transition-opacity",
          isSelected
            ? "bg-primary border-primary text-primary-foreground"
            : "border-white/90 bg-black/25 opacity-0 group-hover:opacity-100"
        )}
      >
        {isSelected && <Check className="size-3" strokeWidth={3} />}
      </span>
      {isSelected && (
        <span className="ring-primary pointer-events-none absolute inset-0 rounded-md ring-2 ring-inset" />
      )}
    </div>
  );
});
