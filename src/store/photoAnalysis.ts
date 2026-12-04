import { create } from "zustand";

import { analyzeExistingPhoto } from "@/utils/photoAnalysis";
import {
  missingMetadata,
  needsAnalysis,
  type PhotoMetadata,
} from "@/utils/photoMetadata";

import { useGalleryStore } from "./useGalleryStore";

export const usePhotoAnalysis = create<{
  progress: null | { completed: number; total: number };
}>(() => ({ progress: null }));

// Results go into the document in one change at the end, so that the whole
// analysis is one undo step.
export async function analyzePhotos(): Promise<void> {
  if (usePhotoAnalysis.getState().progress) return;
  const pending = Object.values(useGalleryStore.getState().photos).filter(
    needsAnalysis
  );
  if (pending.length === 0) return;

  const updates: Record<string, PhotoMetadata> = {};
  usePhotoAnalysis.setState({
    progress: { completed: 0, total: pending.length },
  });
  try {
    for (const [index, photo] of pending.entries()) {
      try {
        updates[photo.id] = missingMetadata(
          photo,
          await analyzeExistingPhoto(photo)
        );
      } catch (error) {
        console.warn(`Could not analyze ${photo.file.name}:`, error);
      }
      usePhotoAnalysis.setState({
        progress: { completed: index + 1, total: pending.length },
      });
    }
    useGalleryStore.getState().updatePhotoMetadata(updates);
  } finally {
    usePhotoAnalysis.setState({ progress: null });
  }
}
