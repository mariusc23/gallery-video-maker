import { useState } from "react";

import type { AspectRatioId } from "@/types";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ASPECT_OPTIONS, aspectLabel } from "@/data/aspectRatios";
import { recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { adaptSlidesToAspect } from "@/utils/aspectAdapt";

export function AspectRatioPicker({ className }: { className?: string }) {
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const hasSlides = useGalleryStore((state) => state.slides.length > 0);
  const updateSettings = useGalleryStore((state) => state.updateSettings);
  const [pending, setPending] = useState<AspectRatioId | null>(null);

  const handleChange = (value: string) => {
    const next = value as AspectRatioId;
    if (next === aspectRatio) return;
    if (hasSlides) {
      setPending(next);
    } else {
      updateSettings({ aspectRatio: next });
    }
  };

  const apply = (adapt: boolean) => {
    if (!pending) return;
    const next = pending;
    setPending(null);
    recordChange("Change frame", () => {
      updateSettings({ aspectRatio: next });
      if (!adapt) return;
      const { photos, slides, updateSlide } = useGalleryStore.getState();
      for (const slide of adaptSlidesToAspect(slides, photos, next)) {
        updateSlide(slide.id, {
          layoutId: slide.layoutId,
          slotCrops: slide.slotCrops,
        });
      }
    });
  };

  return (
    <>
      <Select onValueChange={handleChange} value={aspectRatio}>
        <SelectTrigger
          aria-label="Video frame"
          className={className}
          size="sm"
          title="Video frame"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ASPECT_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <span
                aria-hidden
                className={`${option.shape} inline-block rounded-[2px] border-2 border-current`}
              />
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <AlertDialog
        onOpenChange={(open) => !open && setPending(null)}
        open={pending !== null}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Change the frame to {pending && aspectLabel(pending)}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Your slides keep their layouts and crop positions. Adapt them to
              switch each layout that does not suit the new frame to a matching
              one and to centre photos on faces again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button onClick={() => apply(false)} variant="outline">
              Keep slides
            </Button>
            <Button onClick={() => apply(true)}>Adapt slides</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
