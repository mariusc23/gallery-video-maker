import { strToU8, Zip, ZipDeflate, ZipPassThrough } from "fflate";

import type { GalleryDocument } from "@/store/history";
import type { AudioTrack, Photo } from "@/types";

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

type WriteChunk = (chunk: Uint8Array<ArrayBuffer>) => Promise<void>;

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

export async function serializeProject(
  document: GalleryDocument,
  onProgress?: (progress: SerializeProgress) => void
): Promise<Blob> {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  await writeProjectZip(
    document,
    async (chunk) => {
      chunks.push(chunk);
    },
    onProgress
  );
  return new Blob(chunks, { type: "application/zip" });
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
    await writeProjectZip(
      document,
      (chunk) => writable.write(chunk),
      onProgress
    );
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

async function openPhoto(photo: Photo): Promise<ReadableStream<Uint8Array>> {
  // Read from the object URL: File.arrayBuffer() can expire.
  const response = await fetch(photo.url);
  if (!response.ok || !response.body) {
    throw new Error(`Could not read ${photo.file.name || photo.id}`);
  }
  return response.body;
}

/**
 * fflate calls back synchronously and the sink writes asynchronously, so
 * writes go through a promise chain. The writer waits for the chain after
 * each push. Thus at most one input chunk is in memory at a time.
 */
async function writeProjectZip(
  document: GalleryDocument,
  write: WriteChunk,
  onProgress?: (progress: SerializeProgress) => void
): Promise<void> {
  const photos = Object.values(document.photos);
  const total =
    photos.reduce((sum, photo) => sum + photo.file.size, 0) +
    document.audioTracks.reduce((sum, track) => sum + track.file.size, 0);
  let current = 0;

  const projectData: ProjectFile = {
    audioTracks: document.audioTracks.map(serializeAudioTrack),
    createdAt: new Date().toISOString(),
    photos: photos.map(serializePhoto),
    settings: document.settings,
    slides: document.slides,
    updatedAt: new Date().toISOString(),
    version: PROJECT_FILE_VERSION,
  };

  let pending = Promise.resolve();
  let zipError: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) {
      zipError = err;
      return;
    }
    pending = pending.then(() => write(chunk as Uint8Array<ArrayBuffer>));
  });
  const flush = async () => {
    await pending;
    if (zipError) throw zipError;
  };

  const addDeflated = (name: string, text: string) => {
    const entry = new ZipDeflate(name, { level: 6 });
    zip.add(entry);
    entry.push(strToU8(text), true);
    return flush();
  };

  const addStored = async (
    name: string,
    stream: ReadableStream<Uint8Array>
  ) => {
    const entry = new ZipPassThrough(name);
    zip.add(entry);
    const reader = stream.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        entry.push(value);
        await flush();
        current = Math.min(current + value.byteLength, total);
        onProgress?.({ current, status: "serializing", total });
      }
    } catch (error) {
      reader.cancel(error).catch(() => {});
      throw error;
    }
    entry.push(new Uint8Array(0), true);
    await flush();
  };

  await addDeflated("project.json", JSON.stringify(projectData, null, 2));

  for (const photo of photos) {
    await addStored(
      `photos/${photo.id}${getExtension(photo)}`,
      await openPhoto(photo)
    );
    if (photo.thumbnail) {
      await addDeflated(`photos/${photo.id}.thumb`, photo.thumbnail);
    }
  }

  for (const track of document.audioTracks) {
    await addStored(
      `audio/${track.id}${audioExtension(track.file)}`,
      track.file.stream()
    );
  }

  zip.end();
  await flush();
}
