import { Button } from "@mariusc23/react/button";
import { Music, Plus } from "lucide-react";

import { importFiles } from "@/app/importFiles";
import { useFilePicker } from "@/app/useFilePicker";
import { useWorkspace } from "@/app/workspace";
import { AUDIO_FILE_ACCEPT } from "@/audio/audioFiles";
import { DropButton } from "@/components/Layout/DropButton";
import { ImportFailures } from "@/components/Layout/ImportFailures";
import { Panel, PanelSection } from "@/components/Layout/Panel";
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
          loading={isAdding}
          onClick={picker.open}
          size="sm"
          variant="outline"
        >
          <Plus />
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
        <div className="p-3">
          <DropButton
            description="Songs play under the slideshow. Drop audio files anywhere, or click to choose them."
            icon={<Music />}
            isBusy={isAdding}
            onClick={picker.open}
            title="Add a song"
          />
        </div>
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
