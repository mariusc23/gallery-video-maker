import type { AspectRatioId } from "@/types";

import type { ExportFps, ExportResolution } from "./types";

export interface ExportPreset {
  aspectRatio: AspectRatioId;
  fps: ExportFps;
  id: string;
  label: string;
  lengthNote?: { seconds: number; text: string };
  maxBytes?: number;
  resolution: ExportResolution;
}

export interface PresetCheck {
  frameMismatch: boolean;
  lengthNote?: string;
  maxBitrate?: number;
  sizeNote?: string;
}

const MB = 1024 * 1024;
// The muxer adds a few percent to the encoded streams, and an encoder
// overshoots its target on busy scenes.
const SIZE_SAFETY = 0.9;
const MIN_VIDEO_BITRATE = 400_000;

// WhatsApp limits are from its help center: Status takes up to 90 s, and a
// video sent in a chat up to 64 MB.
export const EXPORT_PRESETS: ExportPreset[] = [
  {
    aspectRatio: "16:9",
    fps: 30,
    id: "youtube",
    label: "YouTube",
    resolution: "1080p",
  },
  {
    aspectRatio: "16:9",
    fps: 30,
    id: "youtube-4k",
    label: "YouTube 4K",
    resolution: "4k",
  },
  {
    aspectRatio: "9:16",
    fps: 30,
    id: "reels",
    label: "Instagram Reels",
    lengthNote: {
      seconds: 180,
      text: "Instagram may show Reels longer than 3 minutes to fewer people.",
    },
    resolution: "1080p",
  },
  {
    aspectRatio: "9:16",
    fps: 30,
    id: "tiktok",
    label: "TikTok",
    resolution: "1080p",
  },
  {
    aspectRatio: "9:16",
    fps: 30,
    id: "whatsapp-status",
    label: "WhatsApp Status",
    lengthNote: {
      seconds: 90,
      text: "WhatsApp Status plays at most 90 seconds. Make the video shorter or post it in parts.",
    },
    maxBytes: 64 * MB,
    resolution: "720p",
  },
  {
    aspectRatio: "16:9",
    fps: 30,
    id: "whatsapp-chat",
    label: "WhatsApp chat",
    maxBytes: 64 * MB,
    resolution: "720p",
  },
];

export function checkPreset(
  preset: ExportPreset,
  project: { aspectRatio: AspectRatioId; durationSeconds: number },
  audioBitrate: number
): PresetCheck {
  const { durationSeconds } = project;
  const note = preset.lengthNote;
  const check: PresetCheck = {
    frameMismatch: preset.aspectRatio !== project.aspectRatio,
    lengthNote: note && durationSeconds > note.seconds ? note.text : undefined,
  };
  if (!preset.maxBytes || durationSeconds <= 0) return check;
  const fitting = Math.floor(
    (preset.maxBytes * 8 * SIZE_SAFETY) / durationSeconds - audioBitrate
  );
  check.maxBitrate = Math.max(MIN_VIDEO_BITRATE, fitting);
  if (fitting < MIN_VIDEO_BITRATE) {
    const megabytes = Math.round(
      ((check.maxBitrate + audioBitrate) * durationSeconds) / 8 / MB
    );
    check.sizeNote = `At this length the file is about ${megabytes} MB, more than the ${Math.round(preset.maxBytes / MB)} MB that ${preset.label} accepts. Make the video shorter.`;
  }
  return check;
}

export function findPreset(id: string): ExportPreset | undefined {
  return EXPORT_PRESETS.find((preset) => preset.id === id);
}
