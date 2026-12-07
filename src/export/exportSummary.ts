import type { AudioTrack, Photo, Slide } from "@/types";

import { PROJECT_FILE_EXTENSION } from "@/project/types";

const DEFAULT_NAME = "gallery-video";
const MB = 1024 * 1024;
// Characters that one of the common file systems does not accept in a name.
const UNSAFE_NAME_CHARACTERS = /[\\/:*?"<>|\p{Cc}]/gu;

export function defaultExportName(projectFileName: null | string): string {
  if (!projectFileName) return DEFAULT_NAME;
  const name = projectFileName.endsWith(PROJECT_FILE_EXTENSION)
    ? projectFileName.slice(0, -PROJECT_FILE_EXTENSION.length)
    : projectFileName;
  return safeName(name) || DEFAULT_NAME;
}

export function exportFileName(name: string, extension: string): string {
  const base = safeName(name).replace(/\.+$/, "") || DEFAULT_NAME;
  return base.toLowerCase().endsWith(`.${extension}`)
    ? base
    : `${base}.${extension}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * MB) {
    const mb = bytes / MB;
    return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  }
  return `${(bytes / (1024 * MB)).toFixed(1)} GB`;
}

export function formatDuration(seconds: number): string {
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, "0")}`;
}

// A Final Cut project copies the original files, so its size is about the
// size of the media that the slides and the music use.
export function projectMediaBytes(
  slides: Slide[],
  photos: Record<string, Photo>,
  audioTracks: AudioTrack[]
): number {
  const used = new Set(slides.flatMap((slide) => slide.photoIds));
  let bytes = 0;
  for (const id of used) bytes += photos[id]?.file.size ?? 0;
  for (const track of audioTracks) bytes += track.file.size;
  return bytes;
}

// The encoders keep under the target bitrate, and still photos need much
// less, so this is the largest size to expect and not the usual size.
export function videoBytesAtMost(
  videoBitrate: number,
  audioBitrate: number,
  durationSeconds: number
): number {
  return ((videoBitrate + audioBitrate) * durationSeconds) / 8;
}

function safeName(name: string): string {
  return name.replace(UNSAFE_NAME_CHARACTERS, "").trim();
}
