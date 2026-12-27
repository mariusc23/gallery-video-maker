import { Button } from "@mariusc23/react/button";
import { IconButton } from "@mariusc23/react/icon-button";
import { Slider } from "@mariusc23/react/slider";
import { AudioWaveform, Music, Play, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { AudioTrack } from "@/types";

import { fadeOutSeconds } from "@/audio/musicEnvelope";
import { MIN_TRACK_SECONDS } from "@/audio/trackDrag";
import { SwitchField } from "@/components/Layout/Panel";
import { beginPointerGesture, recordChange } from "@/store/history";
import {
  type AudioTrackUpdate,
  useGalleryStore,
} from "@/store/useGalleryStore";

import { auditionRange, startAudition } from "./audition";
import { detectTrackBeats, useBeatDetectionStore } from "./beatDetectionStore";

const MAX_FADE_SECONDS = 10;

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

  const [isAuditioning, setIsAuditioning] = useState(false);
  const stopAuditionRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopAuditionRef.current?.(), []);

  const toggleAudition = () => {
    if (stopAuditionRef.current) {
      stopAuditionRef.current();
      return;
    }
    setIsAuditioning(true);
    stopAuditionRef.current = startAudition(
      track.url,
      auditionRange(track),
      () => {
        stopAuditionRef.current = null;
        setIsAuditioning(false);
      }
    );
  };

  const trimEnd = track.trimEnd ?? track.duration;
  const autoFadeOut = fadeOutSeconds(track, videoDuration);

  const edit = (label: string, key: string, updates: AudioTrackUpdate) =>
    recordChange(label, () => updateAudioTrack(track.id, updates), {
      mergeKey: `music:${track.id}:${key}`,
    });

  return (
    <div className="bg-card space-y-4 rounded-lg border p-3">
      <div className="flex items-center gap-2.5">
        <span className="bg-chart-3/15 text-chart-3 flex size-8 shrink-0 items-center justify-center rounded-md">
          <Music className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{track.name}</div>
          <div className="text-muted-foreground text-xs tabular-nums">
            {formatTime(track.duration)}
            {track.bpm !== undefined && ` · ${track.bpm} BPM`}
            {track.beats?.length === 0 && " · No beat found"}
          </div>
        </div>
        <IconButton
          label={
            isAuditioning
              ? `Stop ${track.name}`
              : `Play the trimmed part of ${track.name}`
          }
          onClick={toggleAudition}
          tooltip={isAuditioning ? "Stop" : "Play the trimmed part"}
        >
          {isAuditioning ? <Square /> : <Play />}
        </IconButton>
        <IconButton
          label={`Remove ${track.name}`}
          onClick={() => removeAudioTrack(track.id)}
          tooltip="Remove"
        >
          <Trash2 />
        </IconButton>
      </div>

      <div className="grid grid-cols-2 items-end gap-x-4 gap-y-3 **:data-[slot=slider-value]:text-xs">
        <Slider
          formatValue={(volume) => `${Math.round(volume * 100)}%`}
          label="Volume"
          max={1}
          min={0}
          onPointerDownCapture={() =>
            beginPointerGesture("Change music volume")
          }
          onValueChange={(volume) =>
            edit("Change music volume", "volume", { volume })
          }
          step={0.01}
          value={track.volume}
        />

        <Slider
          formatValue={formatTime}
          label="Starts at"
          max={Math.max(videoDuration, track.startTime, 1)}
          min={0}
          onPointerDownCapture={() => beginPointerGesture("Move music")}
          onValueChange={(startTime) =>
            edit("Move music", "start", { startTime })
          }
          step={0.1}
          value={track.startTime}
        />

        <Slider
          className="col-span-2"
          formatValue={formatTime}
          getAriaLabel={(index) => (index === 0 ? "Song start" : "Song end")}
          label="Trim"
          max={track.duration}
          min={0}
          minStepsBetweenValues={Math.min(
            MIN_TRACK_SECONDS * 10,
            Math.floor(track.duration * 10)
          )}
          onPointerDownCapture={() => beginPointerGesture("Trim music")}
          onValueChange={([trimStart, end]) => {
            edit("Trim music", "trim", {
              trimEnd: end >= track.duration ? undefined : end,
              trimStart,
            });
          }}
          step={0.1}
          thumbCollisionBehavior="none"
          value={[track.trimStart, trimEnd]}
        />

        <Slider
          formatValue={(fadeIn) => `${fadeIn.toFixed(1)}s`}
          label="Fade in"
          max={MAX_FADE_SECONDS}
          min={0}
          onPointerDownCapture={() => beginPointerGesture("Change music fade")}
          onValueChange={(fadeIn) =>
            edit("Change music fade", "fadeIn", { fadeIn })
          }
          step={0.1}
          value={track.fadeIn}
        />

        <Slider
          formatValue={(fadeOut) =>
            autoFadeOut > fadeOut
              ? `${autoFadeOut.toFixed(1)}s at video end`
              : `${fadeOut.toFixed(1)}s`
          }
          label="Fade out"
          max={MAX_FADE_SECONDS}
          min={0}
          onPointerDownCapture={() => beginPointerGesture("Change music fade")}
          onValueChange={(fadeOut) =>
            edit("Change music fade", "fadeOut", { fadeOut })
          }
          step={0.1}
          value={track.fadeOut}
        />
      </div>

      <SwitchField
        checked={track.duckUnderClips}
        hint="Lowers the music while a video clip plays its own sound."
        label="Quieter under clips"
        onChange={() =>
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
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          loading={isDetecting}
          onClick={() => void detectTrackBeats(track)}
          size="sm"
          variant="outline"
        >
          <AudioWaveform />
          {track.beats ? "Detect again" : "Detect beats"}
        </Button>
        {detectionError && (
          <span className="text-destructive text-xs">{detectionError}</span>
        )}
      </div>
    </div>
  );
}

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
}
