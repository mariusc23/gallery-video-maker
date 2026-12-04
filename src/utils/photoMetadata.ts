import type { Photo } from "@/types";

export type PhotoMetadata = Partial<
  Pick<
    Photo,
    "faceCenter" | "faces" | "hash" | "location" | "sharpness" | "takenAt"
  >
>;

const METADATA_KEYS = [
  "faceCenter",
  "faces",
  "hash",
  "location",
  "sharpness",
  "takenAt",
] as const;

// Analysis only fills gaps, so it never replaces what import found or what
// an earlier analysis stored.
export function missingMetadata(
  photo: Photo,
  found: PhotoMetadata
): PhotoMetadata {
  const missing: PhotoMetadata = {};
  for (const key of METADATA_KEYS) {
    if (photo[key] === undefined && found[key] !== undefined) {
      Object.assign(missing, { [key]: found[key] });
    }
  }
  return missing;
}

export function needsAnalysis(photo: Photo): boolean {
  return photo.hash === undefined || photo.faces === undefined;
}
