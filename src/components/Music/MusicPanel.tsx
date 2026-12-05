import { LoaderCircle, Music, Plus } from "lucide-react";

import { importFiles } from "@/app/importFiles";
import { useFilePicker } from "@/app/useFilePicker";
import { useWorkspace } from "@/app/workspace";
import { AUDIO_FILE_ACCEPT } from "@/audio/audioFiles";
import { ImportFailures } from "@/components/Layout/ImportFailures";
import { Panel, PanelSection } from "@/components/Layout/Panel";
import { Button } from "@/components/ui/button";
import { useGalleryStore } from "@/store/useGalleryStore";

import { BeatPulseControl } from "./BeatPulseControl";
import { FitToBeatsControl } from "./FitToBeatsControl";
import { MusicTrackCard } from "./MusicTrackCard";

export function MusicPanel() {
  const audioTracks = useGalleryStore((state) => state.audioTracks);
  const videoFrames = useGalleryStore((state) =>
    state.slides.reduce((sum, slide) => sum + slide.duration, 0)
  );
  const fps = useGalleryStore((state) => state.fps);
  const isAdding = useWorkspace((state) => state.isAddingMusic);
  const picker = useFilePicker(AUDIO_FILE_ACCEPT, (files) => {
    void importFiles(files);
  });

  return (
    <Panel
      actions={
        <Button
          disabled={isAdding}
          onClick={picker.open}
          size="sm"
          variant="outline"
        >
          {isAdding ? <LoaderCircle className="animate-spin" /> : <Plus />}
          Add
        </Button>
      }
      subtitle={
        audioTracks.length > 0 &&
        `${audioTracks.length} ${audioTracks.length === 1 ? "song" : "songs"}`
      }
      title="Music"
    >
      {picker.input}
      <ImportFailures />

      {audioTracks.length === 0 ? (
        <button
          className="border-muted-foreground/25 hover:border-primary/60 hover:bg-primary/5 text-muted-foreground m-3 flex min-h-48 w-[calc(100%-1.5rem)] flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-6 text-center transition-colors"
          disabled={isAdding}
          onClick={picker.open}
          type="button"
        >
          {isAdding ? (
            <LoaderCircle className="size-8 animate-spin" strokeWidth={1.5} />
          ) : (
            <Music className="size-8" strokeWidth={1.5} />
          )}
          <span className="text-foreground text-sm font-medium">
            Add a song
          </span>
          <span className="text-xs">
            Songs play under the slideshow. Drop audio files anywhere, or click
            to choose them.
          </span>
        </button>
      ) : (
        <>
          <PanelSection title="Songs">
            {audioTracks.map((track) => (
              <MusicTrackCard
                key={track.id}
                track={track}
                videoDuration={videoFrames / fps}
              />
            ))}
          </PanelSection>
          <PanelSection title="Beats">
            <FitToBeatsControl />
            <BeatPulseControl />
          </PanelSection>
        </>
      )}
    </Panel>
  );
}
