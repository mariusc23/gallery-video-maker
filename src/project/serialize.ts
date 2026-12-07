import { strToU8, Zip, ZipDeflate, ZipPassThrough } from "fflate";

import type { GalleryDocument } from "@/store/history";
import type { AudioTrack, Photo } from "@/types";

import {
  PROJECT_FILE_VERSION,
  type ProjectFile,
  type SerializedAudioTrack,
  type SerializedPhoto,
} from "./types";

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

export async function serializeProject(
  document: GalleryDocument,
  onProgress?: (progress: SerializeProgress) => void
): Promise<Blob> {
  const photoArray = Object.values(document.photos);
  const total = photoArray.length + document.audioTracks.length;

  const projectData: ProjectFile = {
    audioTracks: document.audioTracks.map(serializeAudioTrack),
    createdAt: new Date().toISOString(),
    photos: photoArray.map(serializePhoto),
    settings: document.settings,
    slides: document.slides,
    updatedAt: new Date().toISOString(),
    version: PROJECT_FILE_VERSION,
  };

  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];

    const zipStream = new Zip((err, chunk, final) => {
      if (err) {
        reject(err);
        return;
      }
      if (chunk) {
        chunks.push(chunk);
      }
      if (final) {
        // Convert chunks to ArrayBuffers for Blob compatibility
        const blobParts = chunks.map((c) => c.buffer as ArrayBuffer);
        resolve(new Blob(blobParts, { type: "application/zip" }));
      }
    });

    // Add project.json (small, can compress)
    const projectJson = new ZipDeflate("project.json", { level: 6 });
    zipStream.add(projectJson);
    projectJson.push(strToU8(JSON.stringify(projectData, null, 2)), true);

    // Process photos one at a time
    const processPhotos = async () => {
      for (let i = 0; i < photoArray.length; i++) {
        const photo = photoArray[i];
        const extension = getExtension(photo);

        // Add photo file (no compression - images are already compressed)
        const photoFile = new ZipPassThrough(`photos/${photo.id}${extension}`);
        zipStream.add(photoFile);

        // Fetch from Object URL (more reliable than File.arrayBuffer which can expire)
        const response = await fetch(photo.url);
        const arrayBuffer = await response.arrayBuffer();
        photoFile.push(new Uint8Array(arrayBuffer), true);

        // Add thumbnail (small, can compress)
        if (photo.thumbnail) {
          const thumbFile = new ZipDeflate(`photos/${photo.id}.thumb`, {
            level: 6,
          });
          zipStream.add(thumbFile);
          thumbFile.push(strToU8(photo.thumbnail), true);
        }

        onProgress?.({
          current: i + 1,
          status: "serializing",
          total,
        });

        // Allow GC between photos
        await new Promise((r) => setTimeout(r, 0));
      }

      for (let i = 0; i < document.audioTracks.length; i++) {
        const track = document.audioTracks[i];
        const audioFile = new ZipPassThrough(
          `audio/${track.id}${audioExtension(track.file)}`
        );
        zipStream.add(audioFile);
        audioFile.push(new Uint8Array(await track.file.arrayBuffer()), true);
        onProgress?.({
          current: photoArray.length + i + 1,
          status: "serializing",
          total,
        });
      }

      zipStream.end();
    };

    processPhotos().catch(reject);
  });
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
