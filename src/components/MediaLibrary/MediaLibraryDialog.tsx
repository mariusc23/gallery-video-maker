import { useEffect, useState } from "react";

import type { AspectRatioId } from "@/types";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { layoutsForAspect } from "@/data/layouts";
import { useGalleryStore } from "@/store/useGalleryStore";

import { MediaGrid } from "./MediaGrid";
import { MediaLibraryTools } from "./MediaLibraryTools";
import { MediaUploadZone } from "./MediaUploadZone";

interface MediaLibraryDialogProps {
  initialSelectedPhotoIds?: string[];
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

const AUTO_LAYOUT_HINTS: Record<AspectRatioId, string> = {
  "1:1":
    "Videos get their own slide, photos of the same orientation are paired",
  "9:16":
    "Videos and portrait photos get their own slide, landscape photos are stacked in pairs",
  "16:9":
    "Videos and landscape photos get their own slide, portrait photos are paired side by side",
};

export function MediaLibraryDialog({
  initialSelectedPhotoIds,
  onOpenChange,
  open,
}: MediaLibraryDialogProps) {
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<Set<string>>(
    new Set()
  );
  const [selectedLayoutId, setSelectedLayoutId] = useState<string>("auto");
  const [lastClickedPhotoId, setLastClickedPhotoId] = useState<null | string>(
    null
  );

  // Update selection when initialSelectedPhotoIds changes (e.g., when dialog opens with dropped photos)
  useEffect(() => {
    if (initialSelectedPhotoIds && initialSelectedPhotoIds.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedPhotoIds(new Set(initialSelectedPhotoIds));
    }
  }, [initialSelectedPhotoIds]);

  const photos = useGalleryStore((state) => state.photos);
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const photoList = Object.values(photos);
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);
  const slides = useGalleryStore((state) => state.slides);

  const createSlidesFromPhotos = useGalleryStore(
    (state) => state.createSlidesFromPhotos
  );
  const createSlidesAutoLayout = useGalleryStore(
    (state) => state.createSlidesAutoLayout
  );
  const addPhotosToSelectedSlides = useGalleryStore(
    (state) => state.addPhotosToSelectedSlides
  );

  // Check if selected slides have empty slots
  const selectedSlides = slides.filter((s) => selectedSlideIds.has(s.id));
  const hasEmptySlots = selectedSlides.some((s) =>
    s.photoIds.some((id) => !id || id === "")
  );

  const handleCreateSlides = () => {
    const photoIds = Array.from(selectedPhotoIds);
    if (photoIds.length === 0) return;

    if (selectedLayoutId === "auto") {
      createSlidesAutoLayout(photoIds);
    } else {
      createSlidesFromPhotos(photoIds, selectedLayoutId || undefined);
    }
    setSelectedPhotoIds(new Set());
    setSelectedLayoutId("");
    setLastClickedPhotoId(null);
    onOpenChange(false);
  };

  const handleTogglePhoto = (photoId: string, event?: React.MouseEvent) => {
    const isMultiSelect = event?.metaKey || event?.ctrlKey;
    const isRangeSelect = event?.shiftKey;

    // Prevent text selection when using modifier keys
    if (isMultiSelect || isRangeSelect) {
      event?.preventDefault();
    }

    if (isRangeSelect && lastClickedPhotoId) {
      // Range selection
      const currentIndex = photoList.findIndex((p) => p.id === photoId);
      const lastIndex = photoList.findIndex((p) => p.id === lastClickedPhotoId);

      if (currentIndex !== -1 && lastIndex !== -1) {
        const startIndex = Math.min(currentIndex, lastIndex);
        const endIndex = Math.max(currentIndex, lastIndex);

        setSelectedPhotoIds((prev) => {
          const next = new Set(prev);
          for (let i = startIndex; i <= endIndex; i++) {
            next.add(photoList[i].id);
          }
          return next;
        });
        setLastClickedPhotoId(photoId);
      }
    } else if (isMultiSelect) {
      // Toggle individual selection
      setSelectedPhotoIds((prev) => {
        const next = new Set(prev);
        if (next.has(photoId)) {
          next.delete(photoId);
        } else {
          next.add(photoId);
        }
        return next;
      });
      setLastClickedPhotoId(photoId);
    } else {
      // Single selection (toggle)
      setSelectedPhotoIds((prev) => {
        const next = new Set(prev);
        if (next.has(photoId)) {
          next.delete(photoId);
        } else {
          next.add(photoId);
        }
        return next;
      });
      setLastClickedPhotoId(photoId);
    }
  };

  const handleClearSelection = () => {
    setSelectedPhotoIds(new Set());
    setLastClickedPhotoId(null);
  };

  const handleAddToSlides = () => {
    const photoIds = Array.from(selectedPhotoIds);
    if (photoIds.length === 0) return;

    addPhotosToSelectedSlides(photoIds);
    setSelectedPhotoIds(new Set());
    setLastClickedPhotoId(null);
    onOpenChange(false);
  };

  const handleArranged = () => {
    handleClearSelection();
    onOpenChange(false);
  };

  const handlePhotosRemoved = (photoIds: string[]) => {
    setSelectedPhotoIds((prev) => {
      const next = new Set(prev);
      photoIds.forEach((id) => next.delete(id));
      return next;
    });
  };

  const handlePhotosUploaded = (photoIds: string[]) => {
    // Add newly uploaded photos to selection
    setSelectedPhotoIds((prev) => {
      const next = new Set(prev);
      photoIds.forEach((id) => next.add(id));
      return next;
    });
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Media Library</DialogTitle>
          <DialogDescription>
            Upload photos and videos, then create slides from them
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <MediaUploadZone onPhotosUploaded={handlePhotosUploaded} />

          <MediaLibraryTools
            onArranged={handleArranged}
            onPhotosRemoved={handlePhotosRemoved}
            photoIds={photoList.map((photo) => photo.id)}
            selectedPhotoIds={selectedPhotoIds}
          />

          <MediaGrid
            onTogglePhoto={handleTogglePhoto}
            selectedPhotoIds={selectedPhotoIds}
          />

          {selectedPhotoIds.size > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div className="flex items-center justify-between">
                <div className="text-sm">{selectedPhotoIds.size} selected</div>
                <Button
                  onClick={handleClearSelection}
                  size="sm"
                  variant="outline"
                >
                  Clear Selection
                </Button>
              </div>

              {selectedPhotoIds.size > 1 && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Layout</label>
                  <Select
                    onValueChange={setSelectedLayoutId}
                    value={selectedLayoutId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a layout" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">
                        Auto (fit based on orientation)
                      </SelectItem>
                      {layoutsForAspect(aspectRatio).map((layout) => (
                        <SelectItem key={layout.id} value={layout.id}>
                          {layout.name} ({layout.photoCount} photos)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-muted-foreground text-xs">
                    {selectedLayoutId === "auto"
                      ? AUTO_LAYOUT_HINTS[aspectRatio]
                      : "Media will be divided into multiple slides based on the layout"}
                  </p>
                </div>
              )}

              <div className="flex gap-2">
                <Button className="flex-1" onClick={handleCreateSlides}>
                  Create Slides
                </Button>
                {selectedSlideIds.size > 0 && (
                  <Button
                    className="flex-1"
                    disabled={!hasEmptySlots}
                    onClick={handleAddToSlides}
                    variant="secondary"
                  >
                    Add to Selected Slides
                  </Button>
                )}
              </div>
              {selectedSlideIds.size > 0 && !hasEmptySlots && (
                <p className="text-muted-foreground text-center text-xs">
                  Selected slides have no empty slots
                </p>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
