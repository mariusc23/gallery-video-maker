import { strFromU8, unzip } from "fflate";

import type { GalleryDocument } from "@/store/history";
import type { AudioTrack, Photo } from "@/types";

import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import type {
  ProjectFile,
  SerializedAudioTrack,
  SerializedPhoto,
} from "./types";

import { PROJECT_FILE_VERSION } from "./types";

export interface DeserializeProgress {
  current: number;
  status: "deserializing";
  total: number;
}

export async function deserializeProject(
  file: File,
  onProgress?: (progress: DeserializeProgress) => void
): Promise<GalleryDocument> {
  const arrayBuffer = await file.arrayBuffer();

  return new Promise((resolve, reject) => {
    unzip(new Uint8Array(arrayBuffer), (err, files) => {
      if (err) {
        reject(err);
        return;
      }

      try {
        // Parse project.json
        const projectJsonData = files["project.json"];
        if (!projectJsonData) {
          reject(new Error("Invalid project file: missing project.json"));
          return;
        }

        const projectData: unknown = JSON.parse(strFromU8(projectJsonData));
        if (!validateProjectFile(projectData)) {
          reject(new Error("Invalid project file format"));
          return;
        }

        const total = projectData.photos.length;
        const photos: Record<string, Photo> = {};

        // Reconstruct photos
        for (let i = 0; i < projectData.photos.length; i++) {
          const serializedPhoto = projectData.photos[i];
          const photo = reconstructPhoto(serializedPhoto, files);
          photos[photo.id] = photo;

          onProgress?.({
            current: i + 1,
            status: "deserializing",
            total,
          });
        }

        const audioTracks = (projectData.audioTracks ?? []).map((track) =>
          reconstructAudioTrack(track, files)
        );

        resolve({
          audioTracks,
          photos,
          settings: { ...DEFAULT_PROJECT_SETTINGS, ...projectData.settings },
          slides: projectData.slides,
        });
      } catch (error) {
        reject(error);
      }
    });
  });
}

export function restoreAudioTrack(
  serialized: SerializedAudioTrack,
  file: File
): AudioTrack {
  return {
    beats: serialized.beats,
    bpm: serialized.bpm,
    duckUnderClips: serialized.duckUnderClips,
    duration: serialized.duration,
    fadeIn: serialized.fadeIn,
    fadeOut: serialized.fadeOut,
    file,
    id: serialized.id,
    name: serialized.name,
    startTime: serialized.startTime,
    trimEnd: serialized.trimEnd,
    trimStart: serialized.trimStart,
    url: URL.createObjectURL(file),
    volume: serialized.volume,
  };
}

export function restorePhotoMetadata(
  serialized: SerializedPhoto
): Omit<Photo, "file" | "thumbnail" | "url"> {
  return {
    aspectRatio: serialized.aspectRatio,
    faceCenter: serialized.faceCenter,
    faces: serialized.faces,
    hash: serialized.hash,
    height: serialized.height,
    id: serialized.id,
    kind: serialized.kind ?? "image",
    location: serialized.location,
    sharpness: serialized.sharpness,
    takenAt: serialized.takenAt,
    video: serialized.video,
    width: serialized.width,
  };
}

export function validateProjectFile(data: unknown): data is ProjectFile {
  if (!data || typeof data !== "object") return false;
  const obj = data as Record<string, unknown>;

  return (
    (obj.version === 1 || obj.version === PROJECT_FILE_VERSION) &&
    Array.isArray(obj.photos) &&
    Array.isArray(obj.slides) &&
    typeof obj.createdAt === "string" &&
    typeof obj.updatedAt === "string"
  );
}

function reconstructAudioTrack(
  serialized: SerializedAudioTrack,
  files: Record<string, Uint8Array>
): AudioTrack {
  const key = Object.keys(files).find((name) =>
    name.startsWith(`audio/${serialized.id}.`)
  );
  if (!key) throw new Error(`Missing audio file for ${serialized.id}`);
  const file = new File(
    [files[key].buffer as ArrayBuffer],
    serialized.fileName,
    { type: serialized.mimeType }
  );
  return restoreAudioTrack(serialized, file);
}

function reconstructPhoto(
  serialized: SerializedPhoto,
  files: Record<string, Uint8Array>
): Photo {
  // Find the photo file in the ZIP
  const photoKey = Object.keys(files).find(
    (key) =>
      key.startsWith(`photos/${serialized.id}.`) && !key.endsWith(".thumb")
  );

  if (!photoKey) {
    throw new Error(`Missing photo file for ${serialized.id}`);
  }

  const imageData = files[photoKey];
  const photoFile = new File(
    [imageData.buffer as ArrayBuffer],
    serialized.fileName,
    {
      type: serialized.mimeType,
    }
  );
  const url = URL.createObjectURL(photoFile);

  // Get thumbnail
  const thumbKey = `photos/${serialized.id}.thumb`;
  const thumbnail = files[thumbKey] ? strFromU8(files[thumbKey]) : "";

  return {
    ...restorePhotoMetadata(serialized),
    file: photoFile,
    thumbnail,
    url,
  };
}
