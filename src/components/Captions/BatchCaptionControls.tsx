import { Label } from "@/components/ui/label";
import { useGalleryStore } from "@/store/useGalleryStore";

import { CaptionPositionPicker } from "./CaptionPositionPicker";

export function BatchCaptionControls() {
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);
  const slides = useGalleryStore((state) => state.slides);
  const updateCaptions = useGalleryStore((state) => state.updateCaptions);

  const captioned = slides.filter(
    (slide) => slide.caption && selectedSlideIds.has(slide.id)
  );
  if (captioned.length === 0) return null;

  const positions = new Set(captioned.map((slide) => slide.caption!.position));
  const shared = positions.size === 1 ? [...positions][0] : null;

  return (
    <div className="space-y-2">
      <Label className="text-xs">Caption position</Label>
      <CaptionPositionPicker
        onChange={(position) =>
          updateCaptions(
            captioned.map((slide) => slide.id),
            { position }
          )
        }
        value={shared}
      />
      <p className="text-muted-foreground text-xs">
        Applies now to the {captioned.length} selected slide
        {captioned.length === 1 ? "" : "s"} with a caption
      </p>
    </div>
  );
}
