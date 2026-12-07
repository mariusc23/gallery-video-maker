import { Loader2, Music, Plus, Wand2 } from "lucide-react";
import { useRef, useState } from "react";

import type { AspectRatioId } from "@/types";

import { AUDIO_FILE_ACCEPT, isAudioFile } from "@/audio/audioFiles";
import { TitlePlacement } from "@/components/Captions/TitlePlacement";
import { ThemeSwatch } from "@/components/Themes/ThemeSwatch";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { ASPECT_OPTIONS } from "@/data/aspectRatios";
import { frameAspect } from "@/data/layouts";
import { findTheme, type Theme, THEMES } from "@/data/themes";
import { cn } from "@/lib/utils";
import { useGalleryStore } from "@/store/useGalleryStore";
import { BASE_FPS } from "@/utils/clipTiming";
import {
  chooseDraftPhotos,
  type DraftChoices,
  type DraftPace,
} from "@/utils/draft";

import { makeVideo, type MakeVideoStep } from "./makeVideo";

interface MakeVideoDialogProps {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

const BEATS_PER_SLIDE = [1, 2, 4, 8];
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Make a video</DialogTitle>
          <DialogDescription>
            Builds a first draft from the{" "}
            {items.length === 1 ? "item" : `${items.length} items`} in the media
            library: in the order they were taken, with collages, titles and the
            theme. You can change everything afterwards.
          </DialogDescription>
        </DialogHeader>

        <fieldset className="space-y-5" disabled={step !== null}>
          <div className="space-y-2">
            <Label>Theme</Label>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {THEMES.map((theme) => (
                <button
                  aria-pressed={choices.themeId === theme.id}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-md border p-1.5 text-xs",
                    choices.themeId === theme.id
                      ? "border-primary ring-primary ring-1"
                      : "hover:bg-muted"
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
          </div>

          <div className="space-y-2">
            <Label>Frame</Label>
            <div className="flex gap-2">
              {ASPECT_OPTIONS.map((option) => (
                <Button
                  aria-pressed={choices.aspectRatio === option.value}
                  className="flex-1"
                  key={option.value}
                  onClick={() =>
                    update({ aspectRatio: option.value as AspectRatioId })
                  }
                  size="sm"
                  type="button"
                  variant={
                    choices.aspectRatio === option.value ? "default" : "outline"
                  }
                >
                  {option.label}
                </Button>
              ))}
            </div>
          </div>

          <MusicChoice trackNames={audioTracks.map((track) => track.name)} />

          {choices.pace && (
            <PaceChoice
              countsBeats={
                Boolean(findTheme(choices.themeId)?.beatsPerSlide) &&
                audioTracks.length > 0
              }
              onChange={(pace) => update({ pace })}
              pace={choices.pace}
            />
          )}

          <div className="space-y-2">
            <Label>Leave out</Label>
            <div className="flex gap-2">
              <Button
                aria-pressed={choices.dropDuplicates}
                className="flex-1"
                onClick={() =>
                  update({ dropDuplicates: !choices.dropDuplicates })
                }
                size="sm"
                type="button"
                variant={choices.dropDuplicates ? "default" : "outline"}
              >
                Near-duplicates
              </Button>
              <Button
                aria-pressed={choices.dropBlurry}
                className="flex-1"
                onClick={() => update({ dropBlurry: !choices.dropBlurry })}
                size="sm"
                type="button"
                variant={choices.dropBlurry ? "default" : "outline"}
              >
                Blurry photos
              </Button>
            </div>
            <p className="text-muted-foreground text-xs">
              {leftOut.duplicates.length + leftOut.blurry.length > 0
                ? `Leaves out ${describeLeftOut(leftOut.duplicates.length, leftOut.blurry.length)} of the photos analyzed so far. The best shot of each group stays.`
                : "Photos are analyzed first, then the best shot of each group of near-duplicates stays."}
            </p>
          </div>

          <div className="space-y-2">
            <Label>Titles</Label>
            <Select
              onValueChange={(value) =>
                update({ titles: value as DraftChoices["titles"] })
              }
              value={choices.titles}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="day">One per day</SelectItem>
                {hasLocations && (
                  <SelectItem value="dayAndPlace">
                    Per day, with place names
                  </SelectItem>
                )}
                <SelectItem value="none">None</SelectItem>
              </SelectContent>
            </Select>
            {choices.titles !== "none" && (
              <TitlePlacement
                onChange={(titlePlacement) => update({ titlePlacement })}
                value={choices.titlePlacement ?? "slide"}
              />
            )}
          </div>
        </fieldset>

        {step && (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            {STEP_LABELS[step]}
          </p>
        )}
        {error && <p className="text-sm text-red-500">{error}</p>}

        <DialogFooter>
          <Button
            disabled={step !== null}
            onClick={() => onOpenChange(false)}
            variant="outline"
          >
            Cancel
          </Button>
          <Button
            disabled={step !== null || items.length === 0}
            onClick={() => void start()}
          >
            <Wand2 className="mr-2 h-4 w-4" />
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
    <div className="space-y-2">
      <Label>Music</Label>
      <div className="flex items-center gap-3">
        <Music className="text-muted-foreground h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 text-sm">
          {trackNames.length > 0
            ? `${trackNames.join(", ")}. Slides change on the beat when the theme counts beats.`
            : "No music"}
        </span>
        <Button
          disabled={isAdding}
          onClick={() => inputRef.current?.click()}
          size="sm"
          type="button"
          variant="outline"
        >
          {isAdding ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Add a song
        </Button>
      </div>
      {failed.length > 0 && (
        <p className="text-xs text-red-500">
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
    </div>
  );
}

function PaceChoice({
  countsBeats,
  onChange,
  pace,
}: {
  countsBeats: boolean;
  onChange: (pace: DraftPace) => void;
  pace: DraftPace;
}) {
  if (countsBeats && pace.beatsPerSlide) {
    return (
      <div className="space-y-2">
        <Label>Beats per slide</Label>
        <div className="flex gap-2">
          {BEATS_PER_SLIDE.map((beats) => (
            <Button
              aria-pressed={pace.beatsPerSlide === beats}
              className="flex-1"
              key={beats}
              onClick={() => onChange({ ...pace, beatsPerSlide: beats })}
              size="sm"
              type="button"
              variant={pace.beatsPerSlide === beats ? "default" : "outline"}
            >
              {beats}
            </Button>
          ))}
        </div>
        <p className="text-muted-foreground text-xs">
          Fewer beats make faster cuts.
        </p>
      </div>
    );
  }

  const seconds = pace.slideDuration / BASE_FPS;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor="make-video-pace">Seconds per slide</Label>
        <span className="text-muted-foreground text-xs tabular-nums">
          {seconds.toFixed(1)} s
        </span>
      </div>
      <Slider
        id="make-video-pace"
        max={MAX_SLIDE_SECONDS}
        min={MIN_SLIDE_SECONDS}
        onValueChange={([value]) =>
          onChange({ ...pace, slideDuration: Math.round(value * BASE_FPS) })
        }
        step={0.5}
        value={[seconds]}
      />
    </div>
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
