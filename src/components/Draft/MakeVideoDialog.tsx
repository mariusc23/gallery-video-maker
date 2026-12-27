import { Button } from "@mariusc23/react/button";
import { Checkbox } from "@mariusc23/react/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@mariusc23/react/dialog";
import { Fieldset } from "@mariusc23/react/fieldset";
import { Label } from "@mariusc23/react/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mariusc23/react/select";
import { Slider } from "@mariusc23/react/slider";
import { cn } from "@mariusc23/recipes/utils";
import { Music, Plus, Wand2 } from "lucide-react";
import { useRef, useState } from "react";

import { AUDIO_FILE_ACCEPT, isAudioFile } from "@/audio/audioFiles";
import { TitlePlacement } from "@/components/Captions/TitlePlacement";
import { OptionSwitch } from "@/components/Layout/OptionSwitch";
import { Field, FieldGroup, Hint } from "@/components/Layout/Panel";
import { ThemeSwatch } from "@/components/Themes/ThemeSwatch";
import { ASPECT_OPTIONS } from "@/data/aspectRatios";
import { frameAspect } from "@/data/layouts";
import { findTheme, type Theme, THEMES } from "@/data/themes";
import { useGalleryStore } from "@/store/useGalleryStore";
import { BASE_FPS } from "@/utils/clipTiming";
import {
  chooseDraftPhotos,
  type DraftChoices,
  type DraftPace,
} from "@/utils/draft";

import { makeVideo, type MakeVideoStep } from "./makeVideo";

const TITLE_OPTIONS: {
  label: string;
  needsPlaces?: boolean;
  value: DraftChoices["titles"];
}[] = [
  { label: "One per day", value: "day" },
  {
    label: "Per day, with place names",
    needsPlaces: true,
    value: "dayAndPlace",
  },
  { label: "None", value: "none" },
];

interface MakeVideoDialogProps {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

const BEATS_PER_SLIDE = ["1", "2", "4", "8"].map((value) => ({
  label: value,
  value,
}));
const MIN_SLIDE_SECONDS = 1;
const MAX_SLIDE_SECONDS = 6;

const STEP_LABELS: Record<MakeVideoStep, string> = {
  analyzing: "Looking at faces, dates and duplicates…",
  arranging: "Arranging slides…",
  beats: "Finding the beats of the music…",
  places: "Looking up place names…",
};

export function MakeVideoDialog({ onOpenChange, open }: MakeVideoDialogProps) {
  const photos = useGalleryStore((state) => state.photos);
  const audioTracks = useGalleryStore((state) => state.audioTracks);
  const hasSlides = useGalleryStore((state) => state.slides.length > 0);
  const settings = useGalleryStore((state) => state.settings);
  const [choices, setChoices] = useState<DraftChoices>(() => {
    const themeId = settings.themeId ?? "classic";
    return {
      aspectRatio: settings.aspectRatio,
      dropBlurry: true,
      dropDuplicates: true,
      pace: themePace(findTheme(themeId)),
      themeId,
      titles: "day",
    };
  });
  const [step, setStep] = useState<MakeVideoStep | null>(null);
  const [error, setError] = useState<null | string>(null);

  const items = Object.values(photos);
  const hasLocations = items.some((photo) => photo.location);
  const titleOptions = TITLE_OPTIONS.filter(
    (option) => hasLocations || !option.needsPlaces
  );
  const leftOut = chooseDraftPhotos(items, choices);
  const update = (changes: Partial<DraftChoices>) =>
    setChoices((current) => ({ ...current, ...changes }));

  const start = async () => {
    setError(null);
    try {
      await makeVideo(choices, setStep);
      onOpenChange(false);
    } catch (caught) {
      console.warn("Could not make the video", caught);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setStep(null);
    }
  };

  return (
    <Dialog
      onOpenChange={(next) => step === null && onOpenChange(next)}
      open={open}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Make a video</DialogTitle>
          <DialogDescription>
            Builds a first draft from the{" "}
            {items.length === 1 ? "item" : `${items.length} items`} in the media
            library: in the order they were taken, with collages, titles and the
            theme. You can change everything afterwards.
          </DialogDescription>
        </DialogHeader>

        <Fieldset className="space-y-5" disabled={step !== null}>
          <FieldGroup label="Theme">
            <div
              aria-label="Theme"
              className="grid grid-cols-3 gap-2 sm:grid-cols-5"
              role="group"
            >
              {THEMES.map((theme) => (
                <button
                  aria-pressed={choices.themeId === theme.id}
                  className={cn(
                    "focus-visible:border-ring focus-visible:ring-ring/40 flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3",
                    choices.themeId === theme.id
                      ? "border-primary bg-accent"
                      : "hover:bg-accent/50"
                  )}
                  key={theme.id}
                  onClick={() =>
                    update({ pace: themePace(theme), themeId: theme.id })
                  }
                  title={theme.description}
                  type="button"
                >
                  <ThemeSwatch
                    aspect={Math.min(1.5, frameAspect(choices.aspectRatio))}
                    theme={theme}
                  />
                  {theme.name}
                </button>
              ))}
            </div>
          </FieldGroup>

          <FieldGroup label="Frame">
            <OptionSwitch
              aria-label="Frame"
              onChange={(aspectRatio) => update({ aspectRatio })}
              options={ASPECT_OPTIONS}
              value={choices.aspectRatio}
            />
          </FieldGroup>

          <MusicChoice trackNames={audioTracks.map((track) => track.name)} />

          {choices.pace && (
            <PaceChoice
              countsBeats={
                Boolean(findTheme(choices.themeId)?.beatsPerSlide) &&
                audioTracks.length > 0
              }
              disabled={step !== null}
              onChange={(pace) => update({ pace })}
              pace={choices.pace}
            />
          )}

          <FieldGroup label="Leave out">
            <div
              aria-label="Leave out"
              className="flex flex-wrap gap-x-6 gap-y-2"
              role="group"
            >
              <Label>
                <Checkbox
                  checked={choices.dropDuplicates}
                  onCheckedChange={(dropDuplicates) =>
                    update({ dropDuplicates })
                  }
                />
                Near-duplicates
              </Label>
              <Label>
                <Checkbox
                  checked={choices.dropBlurry}
                  onCheckedChange={(dropBlurry) => update({ dropBlurry })}
                />
                Blurry photos
              </Label>
            </div>
            <Hint>
              {leftOut.duplicates.length + leftOut.blurry.length > 0
                ? `Leaves out ${describeLeftOut(leftOut.duplicates.length, leftOut.blurry.length)} of the photos analyzed so far. The best shot of each group stays.`
                : "Photos are analyzed first, then the best shot of each group of near-duplicates stays."}
            </Hint>
          </FieldGroup>

          <Field label="Titles">
            <Select
              items={titleOptions}
              onValueChange={(titles) => titles && update({ titles })}
              value={choices.titles}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {titleOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {choices.titles !== "none" && (
              <TitlePlacement
                onChange={(titlePlacement) => update({ titlePlacement })}
                value={choices.titlePlacement ?? "slide"}
              />
            )}
          </Field>
        </Fieldset>

        {step && (
          <p className="text-muted-foreground text-sm">{STEP_LABELS[step]}</p>
        )}
        {error && <p className="text-destructive text-sm">{error}</p>}

        <DialogFooter>
          <Button
            disabled={step !== null}
            onClick={() => onOpenChange(false)}
            variant="outline"
          >
            Cancel
          </Button>
          <Button
            disabled={items.length === 0}
            loading={step !== null}
            onClick={() => void start()}
          >
            <Wand2 />
            {hasSlides ? "Replace timeline" : "Make video"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function describeLeftOut(duplicates: number, blurry: number): string {
  const parts = [
    duplicates > 0 &&
      `${duplicates} ${duplicates === 1 ? "near-duplicate" : "near-duplicates"}`,
    blurry > 0 && `${blurry} blurry ${blurry === 1 ? "photo" : "photos"}`,
  ].filter(Boolean);
  return parts.join(" and ");
}

function MusicChoice({ trackNames }: { trackNames: string[] }) {
  const addAudioTracks = useGalleryStore((state) => state.addAudioTracks);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);

  const add = async (files: File[]) => {
    const audio = files.filter(isAudioFile);
    setFailed(files.filter((file) => !isAudioFile(file)).map((f) => f.name));
    if (audio.length === 0) return;
    setIsAdding(true);
    try {
      const result = await addAudioTracks(audio);
      setFailed((current) => [...current, ...result.failed]);
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <FieldGroup label="Music">
      <div className="flex items-center gap-3">
        <Music className="text-muted-foreground h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 text-sm">
          {trackNames.length > 0
            ? `${trackNames.join(", ")}. Slides change on the beat when the theme counts beats.`
            : "No music"}
        </span>
        <Button
          loading={isAdding}
          onClick={() => inputRef.current?.click()}
          size="sm"
          type="button"
          variant="outline"
        >
          <Plus />
          Add a song
        </Button>
      </div>
      {failed.length > 0 && (
        <p className="text-destructive text-xs">
          Could not read {failed.join(", ")}
        </p>
      )}
      <input
        accept={AUDIO_FILE_ACCEPT}
        className="hidden"
        multiple
        onChange={(event) => {
          void add(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
        ref={inputRef}
        type="file"
      />
    </FieldGroup>
  );
}

function PaceChoice({
  countsBeats,
  disabled,
  onChange,
  pace,
}: {
  countsBeats: boolean;
  disabled: boolean;
  onChange: (pace: DraftPace) => void;
  pace: DraftPace;
}) {
  if (countsBeats && pace.beatsPerSlide) {
    return (
      <FieldGroup label="Beats per slide">
        <OptionSwitch
          aria-label="Beats per slide"
          onChange={(beats) =>
            onChange({ ...pace, beatsPerSlide: Number(beats) })
          }
          options={BEATS_PER_SLIDE}
          value={String(pace.beatsPerSlide)}
        />
        <Hint>Fewer beats make faster cuts.</Hint>
      </FieldGroup>
    );
  }

  return (
    <Slider
      disabled={disabled}
      formatValue={(seconds) => `${seconds.toFixed(1)} s`}
      label="Seconds per slide"
      max={MAX_SLIDE_SECONDS}
      min={MIN_SLIDE_SECONDS}
      onValueChange={(seconds) =>
        onChange({
          ...pace,
          slideDuration: Math.round(seconds * BASE_FPS),
        })
      }
      step={0.5}
      value={pace.slideDuration / BASE_FPS}
    />
  );
}

function themePace(theme: Theme | undefined): DraftPace | undefined {
  return (
    theme && {
      beatsPerSlide: theme.beatsPerSlide,
      slideDuration: theme.slideDuration,
    }
  );
}
