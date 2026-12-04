import type { MediaKind, Slide, VideoInfo } from "@/types";

export const PROJECT_FILE_EXTENSION = ".gallery";

export interface ProjectFile {
  createdAt: string;
  photos: SerializedPhoto[];
  slides: Slide[];
  updatedAt: string;
  version: 1;
}

export interface SerializedPhoto {
  aspectRatio: number;
  faceCenter?: { x: number; y: number };
  fileName: string;
  height: number;
  id: string;
  kind?: MediaKind;
  mimeType: string;
  video?: VideoInfo;
  width: number;
}
