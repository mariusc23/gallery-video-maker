import { Loader2, Plus } from "lucide-react";
import { useRef, useState } from "react";

import { AUDIO_FILE_ACCEPT, isAudioFile } from "@/audio/audioFiles";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useGalleryStore } from "@/store/useGalleryStore";

import { BeatPulseControl } from "./BeatPulseControl";
import { FitToBeatsControl } from "./FitToBeatsControl";
import { MusicTrackCard } from "./MusicTrackCard";

interface MusicDialogProps {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

export function MusicDialog({ onOpenChange, open }: MusicDialogProps) {
  const audioTracks = useGalleryStore((state) => state.audioTracks);
  const videoFrames = useGalleryStore((state) =>
    state.slides.reduce((sum, slide) => sum + slide.duration, 0)
  );
  const fps = useGalleryStore((state) => state.fps);
  const { addFiles, failed, isAdding } = useAddMusic();
  const [isDragActive, setIsDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const videoDuration = videoFrames / fps;

  const handleDrop = (event: React.DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    setIsDragActive(false);
    void addFiles(Array.from(event.dataTransfer.files));
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className={cn(
          "max-h-[85vh] overflow-y-auto sm:max-w-2xl",
          isDragActive && "ring-primary ring-2"
        )}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setIsDragActive(false);
          }
        }}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
          setIsDragActive(true);
        }}
        onDrop={handleDrop}
      >
        <DialogHeader>
          <DialogTitle>Music</DialogTitle>
          <DialogDescription>
            Add songs to play under the slideshow. Drop audio files here or
            choose them.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {audioTracks.map((track) => (
            <MusicTrackCard
              key={track.id}
              track={track}
              videoDuration={videoDuration}
            />
          ))}

          <div className="flex items-center gap-3">
            <Button
              disabled={isAdding}
              onClick={() => inputRef.current?.click()}
              variant="outline"
            >
              {isAdding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add music
            </Button>
            {failed.length > 0 && (
              <span className="text-xs text-red-500">
                Could not read {failed.join(", ")}
              </span>
            )}
          </div>
          <input
            accept={AUDIO_FILE_ACCEPT}
            className="hidden"
            multiple
            onChange={(event) => {
              void addFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
            ref={inputRef}
            type="file"
          />

          {audioTracks.length > 0 && (
            <>
              <FitToBeatsControl />
              <BeatPulseControl />
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function useAddMusic() {
  const addAudioTracks = useGalleryStore((state) => state.addAudioTracks);
  const [isAdding, setIsAdding] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);

  const addFiles = async (files: File[]) => {
    const audioFiles = files.filter(isAudioFile);
    const skipped = files
      .filter((file) => !isAudioFile(file))
      .map((file) => file.name);
    setFailed(skipped);
    if (audioFiles.length === 0) return;
    setIsAdding(true);
    try {
      const result = await addAudioTracks(audioFiles);
      setFailed([...skipped, ...result.failed]);
    } finally {
      setIsAdding(false);
    }
  };

  return { addFiles, failed, isAdding };
}
