import type { GalleryDocument } from "@/store/history";
import type { AudioTrack, Photo } from "@/types";

import { createImageUrl } from "@/utils/heifImage";
import { finiteOr, resolveSettings } from "@/utils/projectSettings";
import { ZipReader } from "@/utils/zipReader";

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

// Decides where the media of an opened project lives. By default it stays a
// slice of the project file, which is not read until the media is used.
export type KeepMedia = (
  media: { id: string; kind: "audio" | "photo" },
  data: Blob,
  name: string,
  type: string
) => Promise<File>;

export async function deserializeProject(
  file: File,
  onProgress?: (progress: DeserializeProgress) => void,
  keepMedia: KeepMedia = async (_, data, name, type) =>
    new File([data], name, { type })
): Promise<GalleryDocument> {
  const zip = await ZipReader.open(file);
  const projectJson = await zip.text("project.json");
  if (projectJson === null) {
    throw new Error("Invalid project file: missing project.json");
  }
  const projectData: unknown = JSON.parse(projectJson);
  if (!validateProjectFile(projectData)) {
    throw new Error("Invalid project file format");
  }

  const photoNames = mediaNames(zip.names, "photos/");
  const total = projectData.photos.length;
  const photos: Record<string, Photo> = {};
  for (const [index, serialized] of projectData.photos.entries()) {
    const name = photoNames.get(serialized.id);
    const data = name ? await zip.blob(name) : null;
    if (!data) throw new Error(`Missing photo file for ${serialized.id}`);
    const photoFile = await keepMedia(
      { id: serialized.id, kind: "photo" },
      data,
      serialized.fileName,
      serialized.mimeType
    );
    photos[serialized.id] = {
      ...restorePhotoMetadata(serialized),
      file: photoFile,
      thumbnail: (await zip.text(`photos/${serialized.id}.thumb`)) ?? "",
      url: await createImageUrl(photoFile),
    };
    onProgress?.({ current: index + 1, status: "deserializing", total });
  }

  const audioNames = mediaNames(zip.names, "audio/");
  const audioTracks: AudioTrack[] = [];
  for (const serialized of projectData.audioTracks ?? []) {
    const name = audioNames.get(serialized.id);
    const data = name ? await zip.blob(name) : null;
    if (!data) {
      console.warn(`Missing audio file for ${serialized.id}`);
      continue;
    }
    const trackFile = await keepMedia(
      { id: serialized.id, kind: "audio" },
      data,
      serialized.fileName,
      serialized.mimeType
    );
    audioTracks.push(restoreAudioTrack(serialized, trackFile));
  }

  return {
    audioTracks,
    photos,
    settings: resolveSettings(projectData.settings),
    slides: projectData.slides,
  };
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

// Media entries are named by id and extension, such as photos/<id>.jpg. A
// photo also has a thumbnail entry, photos/<id>.thumb.
function mediaNames(names: string[], folder: string): Map<string, string> {
  const byId = new Map<string, string>();
  for (const name of names) {
    if (!name.startsWith(folder) || name.endsWith(".thumb")) continue;
    const dot = name.indexOf(".", folder.length);
    if (dot > folder.length) byId.set(name.slice(folder.length, dot), name);
  }
  return byId;
}
