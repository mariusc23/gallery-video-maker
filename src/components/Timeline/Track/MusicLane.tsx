import { Music } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";

import type { AudioTrack } from "@/types";

import { timelineBeats } from "@/audio/beats";

import { audioTrackSpan } from "./trackGeometry";
import { loadPeaks, peaksInRange } from "./waveform";

// Browsers refuse canvases much wider than this, so wider lanes stretch it.
const MAX_CANVAS_WIDTH = 8192;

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

  return (
    <div className="relative border-t" style={{ height }}>
      <div
        className="absolute top-1 bottom-1 overflow-hidden rounded-sm border border-emerald-600/50 bg-emerald-500/15"
        style={{ left: inset + start * pixelsPerSecond, width }}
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
        <span className="absolute top-0.5 left-1 flex max-w-full items-center gap-1 truncate text-[10px] text-emerald-900 dark:text-emerald-100">
          <Music className="h-2.5 w-2.5 shrink-0" />
          {track.name}
        </span>
      </div>
    </div>
  );
});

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
