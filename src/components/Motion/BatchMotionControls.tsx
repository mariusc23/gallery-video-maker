import { Button } from "@mariusc23/react/button";

import type { MotionPreset } from "@/utils/motionPresets";

import { FieldGroup, Hint } from "@/components/Layout/Panel";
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
    <FieldGroup label="Ken Burns motion">
      <div className="grid grid-cols-4 gap-1.5">
        {PRESETS.map((preset) => (
          <Button
            key={preset.value}
            onClick={() => apply(preset.value)}
            size="sm"
            variant={preset.value === "none" ? "ghost" : "outline"}
          >
            {preset.label}
          </Button>
        ))}
      </div>
      <Hint>
        Applies right away. Neighbouring photos move in opposite directions.
        Faces pans from one face to another, or pushes in on a group.
      </Hint>
    </FieldGroup>
  );
}
