import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@mariusc23/react/alert-dialog";
import { Button } from "@mariusc23/react/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mariusc23/react/select";
import { useState } from "react";

import type { AspectRatioId } from "@/types";

import { ASPECT_OPTIONS, aspectLabel } from "@/data/aspectRatios";
import { useGalleryStore } from "@/store/useGalleryStore";

const FRAME_ITEMS = ASPECT_OPTIONS.map(({ label, shape, value }) => ({
  label: (
    <span className="flex items-center gap-2">
      <span
        aria-hidden
        className={`${shape} rounded-[2px] border-2 border-current`}
      />
      {label}
    </span>
  ),
  value,
}));

export function AspectRatioPicker() {
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const hasSlides = useGalleryStore((state) => state.slides.length > 0);
  const updateSettings = useGalleryStore((state) => state.updateSettings);
  const changeFrame = useGalleryStore((state) => state.changeFrame);
  const [pending, setPending] = useState<AspectRatioId | null>(null);

  const handleChange = (next: AspectRatioId | null) => {
    if (!next || next === aspectRatio) return;
    if (hasSlides) {
      setPending(next);
    } else {
      updateSettings({ aspectRatio: next });
    }
  };

  const apply = (adapt: boolean) => {
    if (!pending) return;
    setPending(null);
    changeFrame(pending, adapt);
  };

  return (
    <>
      <Select
        items={FRAME_ITEMS}
        onValueChange={handleChange}
        value={aspectRatio}
      >
        <SelectTrigger aria-label="Video frame" title="Video frame">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {FRAME_ITEMS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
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
            <AlertDialogClose render={<Button variant="outline" />}>
              Cancel
            </AlertDialogClose>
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
