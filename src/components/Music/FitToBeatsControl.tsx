import { Button } from "@mariusc23/react/button";
import { useState } from "react";

import { withUndoToast } from "@/app/notify";
import { OptionSwitch } from "@/components/Layout/OptionSwitch";
import { FieldGroup, Hint } from "@/components/Layout/Panel";
import { useGalleryStore } from "@/store/useGalleryStore";

const BEATS_PER_SLIDE = ["1", "2", "4", "8"].map((value) => ({
  label: value,
  value,
}));

export function FitToBeatsControl() {
  const [beatsPerSlide, setBeatsPerSlide] = useState("4");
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
  const count = Number(beatsPerSlide);

  return (
    <FieldGroup label="Beats per slide">
      <OptionSwitch
        aria-label="Beats per slide"
        disabled={!beatTrack}
        onChange={setBeatsPerSlide}
        options={BEATS_PER_SLIDE}
        value={beatsPerSlide}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          className="flex-1"
          disabled={!beatTrack || slideCount === 0}
          onClick={() =>
            withUndoToast(
              () => fitSlidesToBeats(count),
              () => `Fitted ${slideCount} slides to the beats`
            )
          }
          size="sm"
          variant="secondary"
        >
          Fit all slides
        </Button>
        <Button
          className="flex-1"
          disabled={!beatTrack || selectedSlideIds.size === 0}
          onClick={() =>
            withUndoToast(
              () => fitSlidesToBeats(count, selectedSlideIds),
              () => `Fitted ${selectedSlideIds.size} slides to the beats`
            )
          }
          size="sm"
          variant="secondary"
        >
          Fit {selectedSlideIds.size || ""} selected
        </Button>
      </div>
      <Hint>
        {beatTrackCount > 1
          ? "Uses the beats of all songs. Clip slides keep their length."
          : beatTrack
            ? `Uses the beats of ${beatTrack.name}${beatTrack.bpm ? ` (${beatTrack.bpm} BPM)` : ""}. Clip slides keep their length.`
            : "Detect the beats of a song first."}
      </Hint>
    </FieldGroup>
  );
}
