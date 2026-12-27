import { Button } from "@mariusc23/react/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@mariusc23/react/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mariusc23/react/select";
import { Slider } from "@mariusc23/react/slider";
import { useMemo, useState } from "react";

import { withUndoToast } from "@/app/notify";
import { TitlePlacement } from "@/components/Captions/TitlePlacement";
import { Field } from "@/components/Layout/Panel";
import { captionEmphasis } from "@/data/layouts";
import { useGalleryStore } from "@/store/useGalleryStore";
import {
  arrangeByDate,
  type ArrangeOptions,
  DEFAULT_ARRANGE_OPTIONS,
} from "@/utils/arrangeByDate";

import { AnalyzePhotosNotice } from "./AnalyzePhotosNotice";
import { usePlaceLookup } from "./usePlaceLookup";

interface ArrangeByDateDialogProps {
  onArranged: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  photoIds: string[];
}

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

type TitleMode = "day" | "dayAndPlace" | "none" | "place";

const COLLAGE_SIZES = [2, 3, 4, 6].map((value) => ({
  label: `Up to ${value}`,
  value,
}));

const TITLE_MODES: {
  label: string;
  needsPlaces: boolean;
  options: Pick<ArrangeOptions, "titlePerDay" | "titlePerPlace">;
  value: TitleMode;
}[] = [
  {
    label: "One per day",
    needsPlaces: false,
    options: { titlePerDay: true, titlePerPlace: false },
    value: "day",
  },
  {
    label: "Per day and place",
    needsPlaces: true,
    options: { titlePerDay: true, titlePerPlace: true },
    value: "dayAndPlace",
  },
  {
    label: "Per place",
    needsPlaces: true,
    options: { titlePerDay: false, titlePerPlace: true },
    value: "place",
  },
  {
    label: "None",
    needsPlaces: false,
    options: { titlePerDay: false, titlePerPlace: false },
    value: "none",
  },
];

export function ArrangeByDateDialog({
  onArranged,
  onOpenChange,
  open,
  photoIds,
}: ArrangeByDateDialogProps) {
  const photos = useGalleryStore((state) => state.photos);
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const collageGap = useGalleryStore((state) => state.settings.collageGap);
  const cornerRadius = useGalleryStore((state) => state.settings.cornerRadius);
  const hasSlides = useGalleryStore((state) => state.slides.length > 0);
  const arrangePhotosByDate = useGalleryStore(
    (state) => state.arrangePhotosByDate
  );
  const [options, setOptions] = useState<ArrangeOptions>(
    DEFAULT_ARRANGE_OPTIONS
  );
  const hasLocations = photoIds.some((id) => photos[id]?.location);
  const usesPlaces = hasLocations && options.titlePerPlace;
  const places = usePlaceLookup(usesPlaces);
  const placeAt = usesPlaces ? places.lookup : undefined;
  const isLoadingPlaces = usesPlaces && !places.lookup && !places.failed;

  const summary = useMemo(() => {
    const slides = arrangeByDate(
      photoIds.map((id) => photos[id]).filter((photo) => photo !== undefined),
      options,
      {
        aspectRatio,
        createId: () => "",
        look: { collageGap, cornerRadius },
        placeAt,
      }
    );
    const titles = slides.filter(
      (slide) => captionEmphasis(slide) === "title"
    ).length;
    const photoSlides = slides.filter(
      (slide) => slide.photoIds.length > 0 && !slide.blurred
    );
    return { slides: photoSlides.length, titles };
  }, [
    aspectRatio,
    collageGap,
    cornerRadius,
    options,
    photoIds,
    photos,
    placeAt,
  ]);

  const update = (changes: Partial<ArrangeOptions>) =>
    setOptions((current) => ({ ...current, ...changes }));

  const arrange = (mode: "append" | "replace") => {
    const before = useGalleryStore.getState().slides.length;
    withUndoToast(
      () => arrangePhotosByDate(photoIds, options, mode, placeAt),
      () => {
        const after = useGalleryStore.getState().slides.length;
        const added = mode === "replace" ? after : after - before;
        return `Arranged ${added === 1 ? "1 slide" : `${added} slides`} by date`;
      }
    );
    onOpenChange(false);
    onArranged();
  };

  const titleModes = TITLE_MODES.filter(
    (mode) => hasLocations || !mode.needsPlaces
  );

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Arrange by date</DialogTitle>
          <DialogDescription>
            Puts {photoIds.length === 1 ? "1 item" : `${photoIds.length} items`}{" "}
            in the order they were taken and combines photos of the same moment
            into collages.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <AnalyzePhotosNotice />

          <Slider
            formatValue={(hours) => (hours === 1 ? "1 hour" : `${hours} hours`)}
            label="New event after a gap of"
            max={12}
            min={1}
            onValueChange={(hours) => update({ eventGapMs: hours * HOUR })}
            step={1}
            value={options.eventGapMs / HOUR}
          />

          <Slider
            formatValue={(minutes) =>
              minutes === 1 ? "1 minute" : `${minutes} minutes`
            }
            label="Combine photos taken within"
            max={15}
            min={1}
            onValueChange={(minutes) =>
              update({ momentGapMs: minutes * MINUTE })
            }
            step={1}
            value={options.momentGapMs / MINUTE}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Photos per collage">
              <Select
                items={COLLAGE_SIZES}
                onValueChange={(maxPerCollage) =>
                  maxPerCollage && update({ maxPerCollage })
                }
                value={options.maxPerCollage}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COLLAGE_SIZES.map((size) => (
                    <SelectItem key={size.value} value={size.value}>
                      {size.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Titles">
              <Select
                items={titleModes}
                onValueChange={(value) =>
                  update(
                    TITLE_MODES.find((mode) => mode.value === value)!.options
                  )
                }
                value={titleMode(options)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {titleModes.map((mode) => (
                    <SelectItem key={mode.value} value={mode.value}>
                      {mode.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          {(options.titlePerDay || options.titlePerPlace) && (
            <TitlePlacement
              onChange={(titlePlacement) => update({ titlePlacement })}
              value={options.titlePlacement}
            />
          )}

          <p className="text-muted-foreground text-sm">
            {summary.slides} {summary.slides === 1 ? "slide" : "slides"}
            {summary.titles > 0 &&
              ` and ${summary.titles} ${summary.titles === 1 ? "title" : "titles"}`}
            {isLoadingPlaces && " · Loading place names…"}
            {usesPlaces &&
              places.failed &&
              (options.titlePerDay
                ? " · Place names are not available, so titles show dates only"
                : " · Place names are not available, so there are no titles")}
          </p>
        </div>

        <DialogFooter>
          {hasSlides && (
            <Button
              disabled={isLoadingPlaces}
              onClick={() => arrange("append")}
              variant="outline"
            >
              Add to end
            </Button>
          )}
          <Button
            disabled={summary.slides === 0 || isLoadingPlaces}
            onClick={() => arrange("replace")}
          >
            {hasSlides ? "Replace timeline" : "Create slides"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function titleMode(options: ArrangeOptions): TitleMode {
  if (options.titlePerPlace) {
    return options.titlePerDay ? "dayAndPlace" : "place";
  }
  return options.titlePerDay ? "day" : "none";
}
