import { strFromU8, unzip } from "fflate";

import type { GalleryDocument } from "@/store/history";
import type { AudioTrack, Photo } from "@/types";

import { createImageUrl } from "@/utils/heifImage";
import { finiteOr, resolveSettings } from "@/utils/projectSettings";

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
    unzip(new Uint8Array(arrayBuffer), async (err, files) => {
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
          const photo = await reconstructPhoto(serializedPhoto, files);
          photos[photo.id] = photo;

          onProgress?.({
            current: i + 1,
            status: "deserializing",
            total,
          });
        }

        const audioTracks = (projectData.audioTracks ?? []).flatMap((track) => {
          const audioTrack = reconstructAudioTrack(track, files);
          if (!audioTrack) console.warn(`Missing audio file for ${track.id}`);
          return audioTrack ? [audioTrack] : [];
        });

        resolve({
          audioTracks,
          photos,
          settings: resolveSettings(projectData.settings),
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
  const duration = finiteOr(serialized.duration, 0);
  return {
    beats: Array.isArray(serialized.beats) ? serialized.beats : undefined,
    bpm: serialized.bpm,
    duckUnderClips: serialized.duckUnderClips !== false,
    duration,
    fadeIn: finiteOr(serialized.fadeIn, 0),
    fadeOut: finiteOr(serialized.fadeOut, 0),
    file,
    id: serialized.id,
    name: serialized.name,
    startTime: finiteOr(serialized.startTime, 0),
    trimEnd:
      serialized.trimEnd === undefined
        ? undefined
        : finiteOr(serialized.trimEnd, duration),
    trimStart: finiteOr(serialized.trimStart, 0),
    url: URL.createObjectURL(file),
    volume: finiteOr(serialized.volume, 1),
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
    subject: serialized.subject,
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
): AudioTrack | null {
  const key = Object.keys(files).find((name) =>
    name.startsWith(`audio/${serialized.id}.`)
  );
  if (!key) return null;
  const file = new File(
    [files[key].buffer as ArrayBuffer],
    serialized.fileName,
    { type: serialized.mimeType }
  );
  return restoreAudioTrack(serialized, file);
}

async function reconstructPhoto(
  serialized: SerializedPhoto,
  files: Record<string, Uint8Array>
): Promise<Photo> {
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
  const url = await createImageUrl(photoFile);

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
