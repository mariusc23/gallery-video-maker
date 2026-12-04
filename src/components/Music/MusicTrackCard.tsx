import { AudioWaveform, Loader2, Music, Trash2 } from "lucide-react";

import type { AudioTrack } from "@/types";

import { fadeOutSeconds } from "@/audio/musicEnvelope";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { beginPointerGesture, recordChange } from "@/store/history";
import {
  type AudioTrackUpdate,
  useGalleryStore,
} from "@/store/useGalleryStore";

import { detectTrackBeats, useBeatDetectionStore } from "./beatDetectionStore";

const MAX_FADE_SECONDS = 10;
const MIN_TRIM_SECONDS = 1;

interface MusicTrackCardProps {
  track: AudioTrack;
  videoDuration: number;
}

export function MusicTrackCard({ track, videoDuration }: MusicTrackCardProps) {
  const updateAudioTrack = useGalleryStore((state) => state.updateAudioTrack);
  const removeAudioTrack = useGalleryStore((state) => state.removeAudioTrack);
  const isDetecting = useBeatDetectionStore(
    (state) => state.running[track.id] ?? false
  );
  const detectionError = useBeatDetectionStore(
    (state) => state.errors[track.id]
  );

  const trimEnd = track.trimEnd ?? track.duration;
  const autoFadeOut = fadeOutSeconds(track, videoDuration);

  const edit = (label: string, key: string, updates: AudioTrackUpdate) =>
    recordChange(label, () => updateAudioTrack(track.id, updates), {
      mergeKey: `music:${track.id}:${key}`,
    });

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex items-center gap-2">
        <Music className="text-muted-foreground h-4 w-4 flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{track.name}</div>
          <div className="text-muted-foreground text-xs tabular-nums">
            {formatTime(track.duration)}
            {track.bpm !== undefined && ` · ${track.bpm} BPM`}
            {track.beats?.length === 0 && " · No beat found"}
          </div>
        </div>
        <Button
          aria-label={`Remove ${track.name}`}
          onClick={() => removeAudioTrack(track.id)}
          size="icon-sm"
          variant="ghost"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Control label="Volume" value={`${Math.round(track.volume * 100)}%`}>
          <Slider
            aria-label="Volume"
            max={1}
            min={0}
            onPointerDown={() => beginPointerGesture("Change music volume")}
            onValueChange={([volume]) =>
              edit("Change music volume", "volume", { volume })
            }
            step={0.01}
            value={[track.volume]}
          />
        </Control>

        <Control label="Starts at" value={formatTime(track.startTime)}>
          <Slider
            aria-label="Start on the timeline"
            max={Math.max(videoDuration, track.startTime, 1)}
            min={0}
            onPointerDown={() => beginPointerGesture("Move music")}
            onValueChange={([startTime]) =>
              edit("Move music", "start", { startTime })
            }
            step={0.1}
            value={[track.startTime]}
          />
        </Control>

        <Control
          className="col-span-2"
          label="Trim"
          value={`${formatTime(track.trimStart)}–${formatTime(trimEnd)}`}
        >
          <Slider
            aria-label="Trim music"
            max={track.duration}
            min={0}
            minStepsBetweenThumbs={Math.min(
              MIN_TRIM_SECONDS * 10,
              Math.floor(track.duration * 10)
            )}
            onPointerDown={() => beginPointerGesture("Trim music")}
            onValueChange={([trimStart, end]) =>
              edit("Trim music", "trim", {
                trimEnd: end >= track.duration ? undefined : end,
                trimStart,
              })
            }
            step={0.1}
            value={[track.trimStart, trimEnd]}
          />
        </Control>

        <Control label="Fade in" value={`${track.fadeIn.toFixed(1)}s`}>
          <Slider
            aria-label="Fade in"
            max={MAX_FADE_SECONDS}
            min={0}
            onPointerDown={() => beginPointerGesture("Change music fade")}
            onValueChange={([fadeIn]) =>
              edit("Change music fade", "fadeIn", { fadeIn })
            }
            step={0.1}
            value={[track.fadeIn]}
          />
        </Control>

        <Control
          label="Fade out"
          value={
            autoFadeOut > track.fadeOut
              ? `${autoFadeOut.toFixed(1)}s at video end`
              : `${track.fadeOut.toFixed(1)}s`
          }
        >
          <Slider
            aria-label="Fade out"
            max={MAX_FADE_SECONDS}
            min={0}
            onPointerDown={() => beginPointerGesture("Change music fade")}
            onValueChange={([fadeOut]) =>
              edit("Change music fade", "fadeOut", { fadeOut })
            }
            step={0.1}
            value={[track.fadeOut]}
          />
        </Control>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          aria-pressed={track.duckUnderClips}
          className="h-7 text-xs"
          onClick={() =>
            recordChange(
              track.duckUnderClips
                ? "Stop lowering music under clips"
                : "Lower music under clips",
              () =>
                updateAudioTrack(track.id, {
                  duckUnderClips: !track.duckUnderClips,
                })
            )
          }
          size="sm"
          variant={track.duckUnderClips ? "secondary" : "outline"}
        >
          Lower under clip sound: {track.duckUnderClips ? "On" : "Off"}
        </Button>
        <Button
          className="h-7 text-xs"
          disabled={isDetecting}
          onClick={() => void detectTrackBeats(track)}
          size="sm"
          variant="outline"
        >
          {isDetecting ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <AudioWaveform className="h-3 w-3" />
          )}
          {isDetecting
            ? "Finding beats…"
            : track.beats
              ? "Detect beats again"
              : "Detect beats"}
        </Button>
        {detectionError && (
          <span className="text-xs text-red-500">{detectionError}</span>
        )}
      </div>
    </div>
  );
}

function Control({
  children,
  className,
  label,
  value,
}: {
  children: React.ReactNode;
  className?: string;
  label: string;
  value: string;
}) {
  return (
    <div className={className}>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground tabular-nums">{value}</span>
      </div>
      {children}
    </div>
  );
}

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
}
