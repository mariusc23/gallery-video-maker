import type { GalleryDocument } from "@/store/history";
import type { AudioTrack, Photo } from "@/types";

import { StoredZip } from "@/utils/storedZip";

import {
  PROJECT_FILE_VERSION,
  type ProjectFile,
  type SerializedAudioTrack,
  type SerializedPhoto,
} from "./types";

export interface ProjectWritable {
  abort(reason?: unknown): Promise<void>;
  close(): Promise<void>;
  write(chunk: Uint8Array<ArrayBuffer>): Promise<void>;
}

export interface SerializeProgress {
  current: number;
  status: "serializing";
  total: number;
}

export function serializeAudioTrack(track: AudioTrack): SerializedAudioTrack {
  return {
    beats: track.beats,
    bpm: track.bpm,
    duckUnderClips: track.duckUnderClips,
    duration: track.duration,
    fadeIn: track.fadeIn,
    fadeOut: track.fadeOut,
    fileName: track.file.name || `${track.id}.mp3`,
    id: track.id,
    mimeType: track.file.type || "audio/mpeg",
    name: track.name,
    startTime: track.startTime,
    trimEnd: track.trimEnd,
    trimStart: track.trimStart,
    volume: track.volume,
  };
}

export function serializePhoto(photo: Photo): SerializedPhoto {
  return {
    aspectRatio: photo.aspectRatio,
    faceCenter: photo.faceCenter,
    faces: photo.faces,
    fileName: photo.file?.name || `${photo.id}.jpg`,
    hash: photo.hash,
    height: photo.height,
    id: photo.id,
    kind: photo.kind,
    location: photo.location,
    mimeType: photo.file?.type || "image/jpeg",
    sharpness: photo.sharpness,
    subject: photo.subject,
    takenAt: photo.takenAt,
    video: photo.video,
    width: photo.width,
  };
}

// The zip refers to the media files and does not copy them, so a project of
// any size downloads without its media in memory.
export async function serializeProject(
  document: GalleryDocument,
  onProgress?: (progress: SerializeProgress) => void
): Promise<Blob> {
  const total = mediaBytes(document);
  return buildProjectZip(document, (current) =>
    onProgress?.({ current, status: "serializing", total })
  );
}

/**
 * Closes the writable only on success. On failure it aborts the writable,
 * so a file system handle keeps its previous contents.
 */
export async function serializeProjectTo(
  writable: ProjectWritable,
  document: GalleryDocument,
  onProgress?: (progress: SerializeProgress) => void
): Promise<void> {
  try {
    const media = mediaBytes(document);
    let total = 2 * media;
    const zip = await buildProjectZip(document, (current) =>
      onProgress?.({ current, status: "serializing", total })
    );
    total = media + zip.size;
    let current = media;
    const reader = zip.stream().getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      await writable.write(value);
      current += value.byteLength;
      onProgress?.({ current, status: "serializing", total });
    }
  } catch (error) {
    await writable.abort(error).catch(() => {});
    throw error;
  }
  await writable.close();
}

function audioExtension(file: File): string {
  const extensions: Record<string, string> = {
    "audio/aac": ".aac",
    "audio/flac": ".flac",
    "audio/mp4": ".m4a",
    "audio/mpeg": ".mp3",
    "audio/ogg": ".ogg",
    "audio/wav": ".wav",
    "audio/webm": ".weba",
    "audio/x-m4a": ".m4a",
    "audio/x-wav": ".wav",
  };
  const fromName = /\.[A-Za-z0-9]+$/.exec(file.name)?.[0];
  return extensions[file.type] ?? fromName?.toLowerCase() ?? ".mp3";
}

// The zip reads every media file once for its checksum, so the progress
// counts the bytes that it has read.
async function buildProjectZip(
  document: GalleryDocument,
  onRead: (bytes: number) => void
): Promise<Blob> {
  const photos = Object.values(document.photos);
  const projectData: ProjectFile = {
    audioTracks: document.audioTracks.map(serializeAudioTrack),
    createdAt: new Date().toISOString(),
    photos: photos.map(serializePhoto),
    settings: document.settings,
    slides: document.slides,
    updatedAt: new Date().toISOString(),
    version: PROJECT_FILE_VERSION,
  };

  const zip = new StoredZip();
  let read = 0;
  const addMedia = async (path: string, file: File) => {
    await zip.add(path, file);
    read += file.size;
    onRead(read);
  };

  await zip.add("project.json", JSON.stringify(projectData, null, 2));
  for (const photo of photos) {
    await addMedia(`photos/${photo.id}${getExtension(photo)}`, photo.file);
    if (photo.thumbnail) {
      await zip.add(`photos/${photo.id}.thumb`, photo.thumbnail);
    }
  }
  for (const track of document.audioTracks) {
    await addMedia(
      `audio/${track.id}${audioExtension(track.file)}`,
      track.file
    );
  }
  return zip.finish();
}

function getExtension(photo: Photo): string {
  const extensions: Record<string, string> = {
    "image/gif": ".gif",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "video/mp4": ".mp4",
    "video/quicktime": ".mov",
    "video/webm": ".webm",
    "video/x-m4v": ".m4v",
    "video/x-matroska": ".mkv",
  };
  const fromName = /\.[A-Za-z0-9]+$/.exec(photo.file?.name ?? "")?.[0];
  return (
    extensions[photo.file?.type ?? ""] ??
    fromName?.toLowerCase() ??
    (photo.kind === "video" ? ".mp4" : ".jpg")
  );
}

function mediaBytes(document: GalleryDocument): number {
  return (
    Object.values(document.photos).reduce(
      (sum, photo) => sum + photo.file.size,
      0
    ) + document.audioTracks.reduce((sum, track) => sum + track.file.size, 0)
  );
}
