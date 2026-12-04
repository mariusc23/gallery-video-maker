import type { Photo } from "@/types";

import { hammingDistance } from "./imageAnalysis";

export interface DuplicateGroup {
  keepId: string;
  photoIds: string[];
}

export interface DuplicateOptions {
  // Burst shots differ more than copies, so photos taken close together may
  // be further apart and still count as one shot.
  burstThreshold: number;
  burstWindowMs: number;
  threshold: number;
}

export const DEFAULT_DUPLICATE_OPTIONS: DuplicateOptions = {
  burstThreshold: 14,
  burstWindowMs: 10_000,
  threshold: 8,
};

const MAX_ASPECT_DIFFERENCE = 0.25;

export function bestShot(photos: Photo[]): Photo {
  return photos.reduce((best, photo) => {
    const sharpness = photo.sharpness ?? 0;
    const bestSharpness = best.sharpness ?? 0;
    if (sharpness !== bestSharpness) {
      return sharpness > bestSharpness ? photo : best;
    }
    return photo.width * photo.height > best.width * best.height ? photo : best;
  });
}

export function findDuplicateGroups(
  photos: Photo[],
  options: DuplicateOptions = DEFAULT_DUPLICATE_OPTIONS
): DuplicateGroup[] {
  const hashed = photos.filter((photo) => photo.hash);
  const parent = hashed.map((_, index) => index);
  const root = (index: number): number => {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]];
      index = parent[index];
    }
    return index;
  };

  for (let i = 0; i < hashed.length; i++) {
    for (let j = i + 1; j < hashed.length; j++) {
      if (isNearDuplicate(hashed[i], hashed[j], options)) {
        parent[root(j)] = root(i);
      }
    }
  }

  const groups = new Map<number, Photo[]>();
  hashed.forEach((photo, index) => {
    const key = root(index);
    groups.set(key, [...(groups.get(key) ?? []), photo]);
  });

  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => ({
      keepId: bestShot(group).id,
      photoIds: group.map((photo) => photo.id),
    }));
}

export function isNearDuplicate(
  a: Photo,
  b: Photo,
  options: DuplicateOptions = DEFAULT_DUPLICATE_OPTIONS
): boolean {
  if (!a.hash || !b.hash || a.kind !== b.kind) return false;
  if (
    Math.abs(Math.log(a.aspectRatio / b.aspectRatio)) > MAX_ASPECT_DIFFERENCE
  ) {
    return false;
  }
  const distance = hammingDistance(a.hash, b.hash);
  if (distance <= options.threshold) return true;
  const isBurst =
    a.takenAt !== undefined &&
    b.takenAt !== undefined &&
    Math.abs(a.takenAt - b.takenAt) <= options.burstWindowMs;
  return isBurst && distance <= options.burstThreshold;
}
