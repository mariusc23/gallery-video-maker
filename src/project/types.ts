import type {
  AudioTrack,
  FaceBox,
  GeoLocation,
  MediaKind,
  ProjectSettings,
  Slide,
  VideoInfo,
} from "@/types";

export const PROJECT_FILE_EXTENSION = ".gallery";
export const PROJECT_FILE_VERSION = 2;

export interface ProjectFile {
  audioTracks?: SerializedAudioTrack[];
  createdAt: string;
  photos: SerializedPhoto[];
  settings?: Partial<ProjectSettings>;
  slides: Slide[];
  updatedAt: string;
  version: 1 | typeof PROJECT_FILE_VERSION;
}

export interface SerializedAudioTrack extends Omit<AudioTrack, "file" | "url"> {
  fileName: string;
  mimeType: string;
}

export interface SerializedPhoto {
  aspectRatio: number;
  faceCenter?: { x: number; y: number };
  faces?: FaceBox[];
  fileName: string;
  hash?: string;
  height: number;
  id: string;
  kind?: MediaKind;
  location?: GeoLocation;
  mimeType: string;
  sharpness?: number;
  subject?: { x: number; y: number };
  takenAt?: number;
  video?: VideoInfo;
  width: number;
}
