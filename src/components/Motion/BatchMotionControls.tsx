import type { MotionPreset } from "@/utils/motionPresets";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { frameAspect } from "@/data/layouts";
import { recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { applyMotionToSlides } from "@/utils/motionEditing";

const PRESETS: { label: string; value: MotionPreset }[] = [
  { label: "Gentle", value: "gentle" },
  { label: "Dynamic", value: "dynamic" },
  { label: "Faces", value: "faces" },
  { label: "Remove", value: "none" },
];

export function BatchMotionControls() {
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);

  const apply = (preset: MotionPreset) => {
    recordChange(
      preset === "none" ? "Remove Ken Burns" : "Add Ken Burns",
      () => {
        const { photos, settings, slides, updateSlide } =
          useGalleryStore.getState();
        const selected = slides.filter((slide) =>
          selectedSlideIds.has(slide.id)
        );
        for (const slide of applyMotionToSlides(
          selected,
          photos,
          preset,
          frameAspect(settings.aspectRatio),
          settings
        )) {
          updateSlide(slide.id, { slotCrops: slide.slotCrops });
        }
      }
    );
  };

  return (
    <div className="space-y-2">
      <Label className="text-xs">Ken Burns motion</Label>
      <div className="grid grid-cols-4 gap-1.5">
        {PRESETS.map((preset) => (
          <Button
            className="flex-1"
            key={preset.value}
            onClick={() => apply(preset.value)}
            size="sm"
            variant={preset.value === "none" ? "ghost" : "outline"}
          >
            {preset.label}
          </Button>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">
        Applies right away. Neighbouring photos move in opposite directions.
        Faces pans from one face to another, or pushes in on a group.
      </p>
    </div>
  );
}
