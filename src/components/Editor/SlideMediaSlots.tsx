import { Button } from "@mariusc23/react/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@mariusc23/react/dialog";
import { Empty, EmptyTitle } from "@mariusc23/react/empty";
import { cn } from "@mariusc23/recipes/utils";
import { Crop, GripVertical, ImagePlus, Maximize, Move, X } from "lucide-react";
import { useMemo, useState } from "react";

import type { Slide, SlotCropConfig } from "@/types";

import { MEDIA_DRAG_TYPE, readDraggedMedia } from "@/app/dragTypes";
import { Hint } from "@/components/Layout/Panel";
import { MediaFilterBar } from "@/components/MediaLibrary/MediaFilterBar";
import { MediaGrid } from "@/components/MediaLibrary/MediaGrid";
import { VideoBadge } from "@/components/MediaLibrary/VideoBadge";
import { frameAspect } from "@/data/layouts";
import { recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { DEFAULT_SLOT_CROP } from "@/types";
import { isVideo } from "@/utils/clipTiming";
import { getSlotCropConfig } from "@/utils/cropUtils";
import { ALL_MEDIA, filterMedia, type MediaQuery } from "@/utils/mediaFilter";
import { slideSlotAspect } from "@/utils/motionEditing";

import { ClipControls } from "./ClipControls";
import { CropPositionEditor } from "./CropPositionEditor";

const SLOT_DRAG_TYPE = "application/x-gallery-slot";

export function SlideMediaSlots({ slide }: { slide: Slide }) {
  const photos = useGalleryStore((state) => state.photos);
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const collageGap = useGalleryStore((state) => state.settings.collageGap);
  const cornerRadius = useGalleryStore((state) => state.settings.cornerRadius);
  const updateSlide = useGalleryStore((state) => state.updateSlide);
  const updateSlotCrop = useGalleryStore((state) => state.updateSlotCrop);
  const placeMediaInSlot = useGalleryStore((state) => state.placeMediaInSlot);

  const [pickerSlot, setPickerSlot] = useState<null | number>(null);
  const [cropSlot, setCropSlot] = useState<null | number>(null);
  const [draggedSlot, setDraggedSlot] = useState<null | number>(null);
  const [dropSlot, setDropSlot] = useState<null | number>(null);

  const isSingle = slide.photoIds.length === 1;
  const look = { collageGap, cornerRadius };
  const slotAspect = (slotIndex: number) =>
    slideSlotAspect(slide, slotIndex, frameAspect(aspectRatio), look);

  const assignPhoto = (slotIndex: number, photoId: string) =>
    placeMediaInSlot(slide.id, slotIndex, photoId);

  const removePhoto = (slotIndex: number) => {
    const photoIds = [...slide.photoIds];
    photoIds[slotIndex] = "";
    recordChange("Remove photo from slide", () => {
      updateSlotCrop(slide.id, slotIndex, {
        ...DEFAULT_SLOT_CROP,
        motion: undefined,
        scale: undefined,
      });
      updateSlide(slide.id, { photoIds });
    });
  };

  const toggleFit = (slotIndex: number) => {
    const current = getSlotCropConfig(slide.slotCrops, slotIndex);
    recordChange("Change fit", () =>
      updateSlotCrop(slide.id, slotIndex, {
        objectFit: current.objectFit === "cover" ? "contain" : "cover",
      })
    );
  };

  const swapSlots = (from: number, to: number) => {
    const photoIds = [...slide.photoIds];
    [photoIds[from], photoIds[to]] = [photoIds[to], photoIds[from]];
    const slotCrops = slide.slotCrops
      ? [...slide.slotCrops]
      : slide.photoIds.map(() => ({ ...DEFAULT_SLOT_CROP }));
    while (slotCrops.length <= Math.max(from, to)) {
      slotCrops.push({ ...DEFAULT_SLOT_CROP });
    }
    [slotCrops[from], slotCrops[to]] = [slotCrops[to], slotCrops[from]];
    recordChange("Swap photos", () =>
      updateSlide(slide.id, { photoIds, slotCrops })
    );
  };

  const handleDrop = (event: React.DragEvent, slotIndex: number) => {
    event.preventDefault();
    setDropSlot(null);
    const [mediaId] = readDraggedMedia(event.dataTransfer);
    if (mediaId) {
      assignPhoto(slotIndex, mediaId);
    } else if (draggedSlot !== null && draggedSlot !== slotIndex) {
      swapSlots(draggedSlot, slotIndex);
    }
    setDraggedSlot(null);
  };

  const cropPhoto =
    cropSlot !== null ? photos[slide.photoIds[cropSlot]] : undefined;

  return (
    <>
      <div className={isSingle ? "" : "grid grid-cols-2 gap-2"}>
        {slide.photoIds.map((photoId, index) => {
          const photo = photoId ? photos[photoId] : undefined;
          const crop = getSlotCropConfig(slide.slotCrops, index);
          const canDrag = !isSingle && !!photo;
          return (
            <div className="space-y-1.5" key={index}>
              <div
                className={cn(
                  "group bg-muted relative overflow-hidden rounded-md transition-shadow",
                  !isSingle && "aspect-square",
                  !photo && "border-muted-foreground/30 border-2 border-dashed",
                  dropSlot === index && "ring-primary ring-2",
                  draggedSlot === index && "opacity-50"
                )}
                draggable={canDrag}
                onDragEnd={() => {
                  setDraggedSlot(null);
                  setDropSlot(null);
                }}
                onDragLeave={() => setDropSlot(null)}
                onDragOver={(event) => {
                  const { types } = event.dataTransfer;
                  if (
                    !types.includes(MEDIA_DRAG_TYPE) &&
                    !types.includes(SLOT_DRAG_TYPE)
                  ) {
                    return;
                  }
                  event.preventDefault();
                  setDropSlot(index);
                }}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData(SLOT_DRAG_TYPE, String(index));
                  setDraggedSlot(index);
                }}
                onDrop={(event) => handleDrop(event, index)}
                style={
                  isSingle
                    ? {
                        aspectRatio: frameAspect(aspectRatio),
                        marginInline: "auto",
                        width: `min(100%, ${10 * frameAspect(aspectRatio)}rem)`,
                      }
                    : undefined
                }
              >
                <button
                  aria-label={photo ? "Replace media" : "Choose media"}
                  className="absolute inset-0 flex items-center justify-center"
                  onClick={() => setPickerSlot(index)}
                  type="button"
                >
                  {photo ? (
                    <>
                      <img
                        alt=""
                        className="h-full w-full object-cover"
                        draggable={false}
                        src={photo.thumbnail}
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
                        <ImagePlus className="size-5" />
                      </span>
                    </>
                  ) : (
                    <ImagePlus className="text-muted-foreground size-5" />
                  )}
                </button>
                {photo && <VideoBadge photo={photo} />}
                {canDrag && (
                  <>
                    <span className="pointer-events-none absolute top-1 left-1 cursor-grab rounded bg-black/50 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
                      <GripVertical className="size-3" />
                    </span>
                    <button
                      aria-label="Remove from slot"
                      className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-black/80 focus-visible:opacity-100"
                      onClick={() => removePhoto(index)}
                      type="button"
                    >
                      <X className="size-3" />
                    </button>
                  </>
                )}
              </div>
              {photo && (
                <div className="flex gap-1">
                  <Button
                    className="flex-1"
                    onClick={() => toggleFit(index)}
                    size="sm"
                    title={
                      crop.objectFit === "cover"
                        ? "Fills the slot. Click to show the whole picture."
                        : "Shows the whole picture. Click to fill the slot."
                    }
                    variant="outline"
                  >
                    {crop.objectFit === "cover" ? <Crop /> : <Maximize />}
                    {crop.objectFit === "cover" ? "Fill" : "Fit"}
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={() => setCropSlot(index)}
                    size="sm"
                    title="Adjust framing and Ken Burns motion"
                    variant={crop.motion ? "secondary" : "outline"}
                  >
                    <Move />
                    {crop.motion ? "Motion" : "Frame"}
                  </Button>
                </div>
              )}
              {photo && isVideo(photo) && (
                <ClipControls
                  crop={crop}
                  photo={photo}
                  slideId={slide.id}
                  slotIndex={index}
                />
              )}
            </div>
          );
        })}
      </div>
      <Hint>
        Click a slot to change it, drop media from the library on it
        {isSingle ? "." : ", or drag slots to swap them."}
      </Hint>

      <MediaPickerDialog
        onOpenChange={(open) => !open && setPickerSlot(null)}
        onPick={(photoId) => {
          if (pickerSlot !== null) assignPhoto(pickerSlot, photoId);
          setPickerSlot(null);
        }}
        open={pickerSlot !== null}
      />

      {cropSlot !== null && cropPhoto && (
        <CropPositionEditor
          cropConfig={getSlotCropConfig(slide.slotCrops, cropSlot)}
          onOpenChange={(open) => !open && setCropSlot(null)}
          onUpdate={(updates: Partial<SlotCropConfig>) =>
            updateSlotCrop(slide.id, cropSlot, updates)
          }
          open
          photo={cropPhoto}
          slideDuration={slide.duration}
          slotAspect={slotAspect(cropSlot)}
        />
      )}
    </>
  );
}

function MediaPickerDialog({
  onOpenChange,
  onPick,
  open,
}: {
  onOpenChange: (open: boolean) => void;
  onPick: (photoId: string) => void;
  open: boolean;
}) {
  const photos = useGalleryStore((state) => state.photos);
  const slides = useGalleryStore((state) => state.slides);
  const [query, setQuery] = useState<MediaQuery>(ALL_MEDIA);
  const photoList = useMemo(() => Object.values(photos), [photos]);
  const usedIds = useMemo(
    () => new Set(slides.flatMap((slide) => slide.photoIds)),
    [slides]
  );
  const shownList = useMemo(
    () => filterMedia(photoList, query, usedIds),
    [photoList, query, usedIds]
  );

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-full sm:max-h-[85dvh] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Choose media</DialogTitle>
          <DialogDescription>
            Pick a photo or video for this slot
          </DialogDescription>
        </DialogHeader>
        {photoList.length === 0 ? (
          <Empty>
            <EmptyTitle>The media library is empty</EmptyTitle>
          </Empty>
        ) : (
          <>
            <MediaFilterBar
              onChange={setQuery}
              query={query}
              shownCount={shownList.length}
              totalCount={photoList.length}
            />
            <div className="-mx-3 min-h-0 flex-1 overflow-y-auto">
              <MediaGrid
                columns={5}
                items={shownList}
                renderItem={(photo) => (
                  <button
                    className="hover:ring-primary focus-visible:ring-ring/40 bg-muted relative aspect-square cursor-pointer overflow-hidden rounded-md outline-none hover:ring-2 focus-visible:ring-3"
                    key={photo.id}
                    onClick={() => onPick(photo.id)}
                    title={photo.file.name}
                    type="button"
                  >
                    <img
                      alt=""
                      className="h-full w-full object-cover"
                      src={photo.thumbnail}
                    />
                    <VideoBadge photo={photo} />
                    {usedIds.has(photo.id) && (
                      <span className="absolute right-1 bottom-1 rounded bg-black/60 px-1 py-px text-[9px] font-medium text-white">
                        Used
                      </span>
                    )}
                  </button>
                )}
              />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
