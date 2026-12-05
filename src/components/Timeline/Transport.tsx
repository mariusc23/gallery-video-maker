import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef } from "react";

import {
  currentPlayerFrame,
  subscribePlayerFrame,
  toggleMuted,
  togglePlayback,
  usePlayerStatus,
} from "@/components/Preview/playerBridge";
import { Button } from "@/components/ui/button";
import { useGalleryStore } from "@/store/useGalleryStore";
import { BASE_FPS } from "@/utils/clipTiming";

export function Transport({ totalFrames }: { totalFrames: number }) {
  const isPlaying = useGalleryStore((state) => state.isPlaying);
  const isReady = usePlayerStatus((state) => state.isReady);
  const isMuted = usePlayerStatus((state) => state.isMuted);
  const timeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const show = (frame: number) => {
      if (timeRef.current) timeRef.current.textContent = formatTime(frame);
    };
    show(currentPlayerFrame());
    const unsubscribeFrames = subscribePlayerFrame(show);
    const unsubscribeStore = useGalleryStore.subscribe((state, previous) => {
      if (state.playheadFrame !== previous.playheadFrame) {
        show(state.playheadFrame);
      }
    });
    return () => {
      unsubscribeFrames();
      unsubscribeStore();
    };
  }, []);

  return (
    <div className="flex items-center gap-1.5">
      <Button
        aria-label={isPlaying ? "Pause" : "Play"}
        className="rounded-full"
        disabled={!isReady}
        onClick={(event) => togglePlayback(event)}
        size="icon-sm"
        title={isPlaying ? "Pause (Space)" : "Play (Space)"}
      >
        {isPlaying ? (
          <Pause className="fill-current" />
        ) : (
          <Play className="translate-x-px fill-current" />
        )}
      </Button>
      <div className="min-w-24 px-1 font-mono text-xs tabular-nums">
        <span ref={timeRef}>0:00.0</span>
        <span className="text-muted-foreground">
          {" "}
          / {formatTime(totalFrames)}
        </span>
      </div>
      <Button
        aria-label={isMuted ? "Unmute" : "Mute"}
        aria-pressed={isMuted}
        disabled={!isReady}
        onClick={toggleMuted}
        size="icon-sm"
        title={isMuted ? "Unmute preview" : "Mute preview"}
        variant="ghost"
      >
        {isMuted ? <VolumeX /> : <Volume2 />}
      </Button>
    </div>
  );
}

function formatTime(frames: number): string {
  const seconds = Math.max(0, frames) / BASE_FPS;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
}
