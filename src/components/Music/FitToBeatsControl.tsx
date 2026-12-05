import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useGalleryStore } from "@/store/useGalleryStore";

const BEATS_PER_SLIDE = [1, 2, 4, 8];

export function FitToBeatsControl() {
  const [beatsPerSlide, setBeatsPerSlide] = useState(4);
  const beatTrack = useGalleryStore((state) =>
    state.audioTracks.find((track) => (track.beats?.length ?? 0) > 0)
  );
  const beatTrackCount = useGalleryStore(
    (state) =>
      state.audioTracks.filter((track) => (track.beats?.length ?? 0) > 0).length
  );
  const slideCount = useGalleryStore((state) => state.slides.length);
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);
  const fitSlidesToBeats = useGalleryStore((state) => state.fitSlidesToBeats);

  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="text-sm font-medium">Fit slides to beats</div>
      <p className="text-muted-foreground text-xs">
        {beatTrackCount > 1
          ? "Uses the beats of all songs. Clip slides keep their length."
          : beatTrack
            ? `Uses the beats of ${beatTrack.name}${beatTrack.bpm ? ` (${beatTrack.bpm} BPM)` : ""}. Clip slides keep their length.`
            : "Detect the beats of a track first."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          disabled={!beatTrack}
          onValueChange={(value) => setBeatsPerSlide(Number(value))}
          value={String(beatsPerSlide)}
        >
          <SelectTrigger aria-label="Beats per slide" className="h-8 w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BEATS_PER_SLIDE.map((count) => (
              <SelectItem key={count} value={String(count)}>
                {count} {count === 1 ? "beat" : "beats"} per slide
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          disabled={!beatTrack || slideCount === 0}
          onClick={() => fitSlidesToBeats(beatsPerSlide)}
          size="sm"
        >
          Fit all slides
        </Button>
        <Button
          disabled={!beatTrack || selectedSlideIds.size === 0}
          onClick={() => fitSlidesToBeats(beatsPerSlide, selectedSlideIds)}
          size="sm"
          variant="outline"
        >
          Fit selected ({selectedSlideIds.size})
        </Button>
      </div>
    </div>
  );
}
