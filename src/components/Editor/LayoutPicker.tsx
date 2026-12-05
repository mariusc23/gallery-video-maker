import type { CollageLayout } from "@/types";

import { cn } from "@/lib/utils";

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
              "hover:border-primary/50 focus-visible:ring-ring/50 rounded-md border p-1 transition-colors outline-none focus-visible:ring-2",
              isActive && "border-primary bg-primary/8 ring-primary ring-1"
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
                      isActive ? "bg-primary/70" : "bg-muted-foreground/30"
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
