import type { PointerEvent as ReactPointerEvent } from "react";

import { Music } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";

import type { AudioTrack } from "@/types";

import { openPanel } from "@/app/workspace";
import { timelineBeats } from "@/audio/beats";
import { draggedTrack, type TrackDragMode } from "@/audio/trackDrag";
import { cn } from "@/lib/utils";
import { beginPointerGesture, recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

import { audioTrackSpan } from "./trackGeometry";
import { loadPeaks, peaksInRange } from "./waveform";

// Browsers refuse canvases much wider than this, so wider lanes stretch it.
const MAX_CANVAS_WIDTH = 8192;
const CLICK_SLOP_PX = 3;

const DRAG_LABELS: Record<TrackDragMode, string> = {
  move: "Move music",
  trimEnd: "Trim music",
  trimStart: "Trim music",
};

export const MusicLane = memo(function MusicLane({
  height,
  inset,
  pixelsPerSecond,
  track,
}: {
  height: number;
  inset: number;
  pixelsPerSecond: number;
  track: AudioTrack;
}) {
  const { end, start } = audioTrackSpan(track);
  const width = Math.max(2, (end - start) * pixelsPerSecond);
  const beatPath = timelineBeats(track)
    .map((beat) => `M${((beat - start) * pixelsPerSecond).toFixed(1)} 0V1`)
    .join("");

  const startDrag = (
    mode: TrackDragMode,
    event: ReactPointerEvent<HTMLElement>
  ) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const handle = event.currentTarget;
    const originX = event.clientX;
    let isDragging = false;
    handle.setPointerCapture(event.pointerId);

    const onMove = (move: PointerEvent) => {
      const dx = move.clientX - originX;
      if (!isDragging) {
        if (Math.abs(dx) < CLICK_SLOP_PX) return;
        isDragging = true;
        beginPointerGesture(DRAG_LABELS[mode]);
      }
      const updates = draggedTrack(track, mode, dx / pixelsPerSecond);
      const current = useGalleryStore
        .getState()
        .audioTracks.find((t) => t.id === track.id);
      if (!current || matches(current, updates)) return;
      recordChange(
        DRAG_LABELS[mode],
        () => useGalleryStore.getState().updateAudioTrack(track.id, updates),
        { mergeKey: `music:${track.id}:drag` }
      );
    };
    const onEnd = (end: PointerEvent) => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onEnd);
      handle.removeEventListener("pointercancel", onEnd);
      if (!isDragging && end.type === "pointerup") openPanel("music");
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onEnd);
    handle.addEventListener("pointercancel", onEnd);
  };

  return (
    <div className="relative border-t" style={{ height }}>
      <div
        aria-label={`${track.name}. Drag to move, click to edit.`}
        className="absolute top-1 bottom-1 cursor-grab overflow-hidden rounded-sm border border-emerald-600/50 bg-emerald-500/15 outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 active:cursor-grabbing"
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openPanel("music");
          }
        }}
        onPointerDown={(event) => startDrag("move", event)}
        role="button"
        style={{ left: inset + start * pixelsPerSecond, width }}
        tabIndex={0}
        title={`${track.name}${track.bpm ? ` · ${Math.round(track.bpm)} BPM` : ""}`}
      >
        <Waveform track={track} width={width} />
        {beatPath && (
          <svg
            aria-hidden
            className="absolute inset-0 h-full"
            preserveAspectRatio="none"
            viewBox={`0 0 ${width} 1`}
            width={width}
          >
            <path
              className="stroke-emerald-700/60"
              d={beatPath}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        <span className="pointer-events-none absolute top-0.5 left-2 flex max-w-full items-center gap-1 truncate text-[10px] text-emerald-900 dark:text-emerald-100">
          <Music className="h-2.5 w-2.5 shrink-0" />
          {track.name}
        </span>
        <TrimHandle
          label={`Trim the start of ${track.name}`}
          onPointerDown={(event) => startDrag("trimStart", event)}
          side="start"
        />
        <TrimHandle
          label={`Trim the end of ${track.name}`}
          onPointerDown={(event) => startDrag("trimEnd", event)}
          side="end"
        />
      </div>
    </div>
  );
});

function matches(track: AudioTrack, updates: Partial<AudioTrack>): boolean {
  return (Object.keys(updates) as (keyof AudioTrack)[]).every(
    (key) => track[key] === updates[key]
  );
}

function TrimHandle({
  label,
  onPointerDown,
  side,
}: {
  label: string;
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  side: "end" | "start";
}) {
  return (
    <div
      aria-label={label}
      className={cn(
        "absolute top-0 bottom-0 z-10 w-1.5 cursor-ew-resize hover:bg-emerald-600/70",
        side === "start" ? "left-0" : "right-0"
      )}
      onPointerDown={onPointerDown}
      role="separator"
      title="Drag to trim"
    />
  );
}

function Waveform({ track, width }: { track: AudioTrack; width: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [peaks, setPeaks] = useState<Float32Array | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadPeaks(track.file).then((result) => {
      if (!cancelled) setPeaks(result);
    });
    return () => {
      cancelled = true;
    };
  }, [track.file]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !peaks) return;
    const range = peaksInRange(
      peaks,
      track.trimStart,
      track.trimEnd ?? track.duration
    );
    const columns = Math.min(MAX_CANVAS_WIDTH, Math.ceil(width));
    canvas.width = columns;
    canvas.height = 32;
    context.clearRect(0, 0, columns, 32);
    context.fillStyle = "rgba(5, 150, 105, 0.55)";
    for (let x = 0; x < columns; x++) {
      const from = Math.floor((x / columns) * range.length);
      const to = Math.max(
        from + 1,
        Math.floor(((x + 1) / columns) * range.length)
      );
      let peak = 0;
      for (let i = from; i < to && i < range.length; i++) {
        if (range[i] > peak) peak = range[i];
      }
      const barHeight = Math.max(1, peak * 32);
      context.fillRect(x, (32 - barHeight) / 2, 1, barHeight);
    }
  }, [peaks, track.duration, track.trimEnd, track.trimStart, width]);

  return (
    <canvas
      aria-hidden
      className="absolute inset-0 h-full"
      ref={canvasRef}
      style={{ width }}
    />
  );
}
