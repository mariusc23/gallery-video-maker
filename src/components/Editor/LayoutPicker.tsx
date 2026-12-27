import { cn } from "@mariusc23/recipes/utils";

import type { CollageLayout } from "@/types";

interface LayoutPickerProps {
  aspect: number;
  layouts: CollageLayout[];
  onChange: (layoutId: string) => void;
  value: null | string;
}

export function LayoutPicker({
  aspect,
  layouts,
  onChange,
  value,
}: LayoutPickerProps) {
  return (
    <div
      aria-label="Layout"
      className={cn("grid gap-1.5", aspect < 1 ? "grid-cols-6" : "grid-cols-4")}
      role="radiogroup"
    >
      {layouts.map((layout) => {
        const isActive = layout.id === value;
        return (
          <button
            aria-checked={isActive}
            aria-label={`${layout.name}, ${layout.photoCount} ${layout.photoCount === 1 ? "photo" : "photos"}`}
            className={cn(
              "hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-ring/40 cursor-pointer rounded-md border p-1 transition-colors outline-none focus-visible:ring-3",
              isActive && "border-primary bg-accent"
            )}
            key={layout.id}
            onClick={() => onChange(layout.id)}
            role="radio"
            title={`${layout.name} (${layout.photoCount})`}
            type="button"
          >
            <div className="relative w-full" style={{ aspectRatio: aspect }}>
              {layout.slots.map((slot) => (
                <div
                  className="absolute p-px"
                  key={slot.id}
                  style={{
                    height: `${slot.height}%`,
                    left: `${slot.x}%`,
                    top: `${slot.y}%`,
                    width: `${slot.width}%`,
                    zIndex: slot.zIndex,
                  }}
                >
                  <div
                    className={cn(
                      "h-full w-full rounded-[2px]",
                      isActive ? "bg-primary" : "bg-muted-foreground/30"
                    )}
                  />
                </div>
              ))}
            </div>
          </button>
        );
      })}
    </div>
  );
}
