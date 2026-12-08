import type { Photo } from "@/types";
import type { PhotoMetadata } from "@/utils/photoMetadata";

import { type Subject, withPhotoSubject } from "@/utils/photoSubject";
import { createPhotoFromFile } from "@/utils/photoUtils";
import { mapWithConcurrency } from "@/utils/pool";

import type { SliceCreator } from "./types";

import { recordChange } from "../history";

export interface PhotoSlice {
  addPhotos: (
    files: File[]
  ) => Promise<{ failed: string[]; photoIds: string[] }>;
  getPhoto: (photoId: string) => Photo | undefined;
  photos: Record<string, Photo>;
  removePhotos: (photoIds: string[]) => void;
  setPhotoSubject: (photoId: string, subject: Subject | undefined) => void;
  updatePhotoMetadata: (updates: Record<string, PhotoMetadata>) => void;
  uploadProgress: null | { completed: number; total: number };
}

export const createPhotoSlice: SliceCreator<PhotoSlice> = (set, get) => ({
  addPhotos: async (files) => {
    const known = new Set(Object.values(get().photos).map(fileSignature));
    const uniqueFiles = files.filter(
      (file) => !known.has(fileSignature({ file }))
    );
    if (uniqueFiles.length === 0) return { failed: [], photoIds: [] };

    const total = uniqueFiles.length;
    let completed = 0;
    set({ uploadProgress: { completed, total } });
    const results = await mapWithConcurrency(
      uniqueFiles,
      importConcurrency(),
      async (file) => {
        try {
          return await createPhotoFromFile(file);
        } catch (error) {
          console.warn(`Could not add ${file.name}`, error);
          return null;
        } finally {
          set({ uploadProgress: { completed: ++completed, total } });
        }
      }
    );
    const newPhotos = results.filter((photo) => photo !== null);
    const failed = uniqueFiles
      .filter((_, index) => results[index] === null)
      .map((file) => file.name);

    if (newPhotos.length === 0) {
      set({ uploadProgress: null });
      return { failed, photoIds: [] };
    }
    recordChange(newPhotos.length === 1 ? "Add photo" : "Add photos", () =>
      set((state) => ({
        photos: {
          ...state.photos,
          ...Object.fromEntries(newPhotos.map((photo) => [photo.id, photo])),
        },
        uploadProgress: null,
      }))
    );
    return { failed, photoIds: newPhotos.map((photo) => photo.id) };
  },

  getPhoto: (photoId) => get().photos[photoId],

  photos: {},

  // A slide goes away with its photos only when no other photo is left on it.
  removePhotos: (photoIds) =>
    recordChange(photoIds.length === 1 ? "Remove photo" : "Remove photos", () =>
      set((state) => {
        const removed = new Set(photoIds);
        const photos = Object.fromEntries(
          Object.entries(state.photos).filter(([id]) => !removed.has(id))
        );
        const slides = state.slides.filter(
          (slide) =>
            !slide.photoIds.some((id) => removed.has(id)) ||
            slide.photoIds.some((id) => id && !removed.has(id))
        );
        return { photos, slides };
      })
    ),

  setPhotoSubject: (photoId, subject) =>
    recordChange(subject ? "Set subject" : "Use detected subject", () =>
      set((state) => withPhotoSubject(state, photoId, subject))
    ),

  updatePhotoMetadata: (updates) =>
    recordChange("Analyze photos", () =>
      set((state) => {
        const photos = { ...state.photos };
        let changed = false;
        for (const [id, metadata] of Object.entries(updates)) {
          if (!photos[id] || Object.keys(metadata).length === 0) continue;
          photos[id] = { ...photos[id], ...metadata };
          changed = true;
        }
        return changed ? { photos } : state;
      })
    ),

  uploadProgress: null,
});

function fileSignature({ file }: Pick<Photo, "file">): string {
  return `${file.name}:${file.size}`;
}

// Each import in progress keeps a full-size decoded image in memory. The
// limit of 4 keeps the memory use low on computers with many cores.
function importConcurrency(): number {
  return Math.min(4, globalThis.navigator?.hardwareConcurrency || 1);
}
