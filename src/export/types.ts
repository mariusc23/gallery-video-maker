import type { AspectRatioId, AudioTrack, ProjectSettings } from "@/types";

export const AUDIO_BITRATE = 192_000;

export type ExportFormat = "fcpxml" | "video";
export type ExportFps = 24 | 30 | 60;
export type ExportResolution = "4k" | "720p" | "1080p";

export interface ResolutionConfig {
  bitrate: number;
  height: number;
  label: string;
  width: number;
}

export const RESOLUTION_CONFIGS: Record<ExportResolution, ResolutionConfig> = {
  "4k": {
    bitrate: 35_000_000,
    height: 2160,
    label: "4K (Ultra HD)",
    width: 3840,
  },
  "720p": { bitrate: 5_000_000, height: 720, label: "720p (HD)", width: 1280 },
  "1080p": {
    bitrate: 10_000_000,
    height: 1080,
    label: "1080p (Full HD)",
    width: 1920,
  },
};

export function resolutionFor(
  resolution: ExportResolution,
  aspectRatio: AspectRatioId
): ResolutionConfig {
  const landscape = RESOLUTION_CONFIGS[resolution];
  const long = landscape.width;
  const short = landscape.height;
  const [width, height] =
    aspectRatio === "16:9"
      ? [long, short]
      : aspectRatio === "9:16"
        ? [short, long]
        : [short, short];
  const bitrate =
    Math.round((landscape.bitrate * (width * height)) / (long * short) / 1e5) *
    1e5;
  return { ...landscape, bitrate, height, width };
}

export const FPS_OPTIONS: { label: string; value: ExportFps }[] = [
  { label: "24 fps (Cinema)", value: 24 },
  { label: "30 fps (Standard)", value: 30 },
  { label: "60 fps (Smooth)", value: 60 },
];

export const FORMAT_OPTIONS: { label: string; value: ExportFormat }[] = [
  { label: "Video file", value: "video" },
  { label: "Final Cut Pro project", value: "fcpxml" },
];

export interface ExportOptions {
  aspectRatio: AspectRatioId;
  audioTracks?: AudioTrack[];
  fps: ExportFps;
  maxBitrate?: number; // video bits per second, to keep the file under a size
  omitFinalCutPulse?: boolean;
  resolution: ExportResolution;
  settings?: ProjectSettings;
}

export interface ExportProgress {
  currentFrame: number;
  error?: string;
  estimatedTimeRemaining: null | number;
  percentage: number;
  status: ExportStatus;
  totalFrames: number;
}

export type ExportStatus =
  | "cancelled"
  | "complete"
  | "encoding"
  | "error"
  | "idle"
  | "preparing"
  | "rendering";

export function exportConfig(options: ExportOptions): ResolutionConfig {
  const config = resolutionFor(options.resolution, options.aspectRatio);
  return options.maxBitrate
    ? { ...config, bitrate: Math.min(config.bitrate, options.maxBitrate) }
    : config;
}
