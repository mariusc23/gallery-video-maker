import { create } from "zustand";

import { useGalleryStore } from "@/store/useGalleryStore";

import { notifyChange } from "./notify";
import { setMediaSelection, useWorkspace } from "./workspace";

interface MediaRemoval {
  pending: null | string[];
}

export const useMediaRemoval = create<MediaRemoval>(() => ({ pending: null }));

export function cancelMediaRemoval(): void {
  useMediaRemoval.setState({ pending: null });
}

export function confirmMediaRemoval(): void {
  const { pending } = useMediaRemoval.getState();
  useMediaRemoval.setState({ pending: null });
  if (pending) removeMedia(pending);
}

// Media that no slide uses goes at once, because Undo brings it back. Media on
// slides asks first, because the slides change too.
export function requestMediaRemoval(photoIds: string[]): void {
  if (photoIds.length === 0) return;
  if (slidesUsing(photoIds) === 0) removeMedia(photoIds);
  else useMediaRemoval.setState({ pending: photoIds });
}

export function slidesUsing(photoIds: string[]): number {
  const ids = new Set(photoIds);
  return useGalleryStore
    .getState()
    .slides.filter((slide) => slide.photoIds.some((id) => ids.has(id))).length;
}

function removeMedia(photoIds: string[]): void {
  useGalleryStore.getState().removePhotos(photoIds);
  const removed = new Set(photoIds);
  const selection = useWorkspace.getState().mediaSelection;
  setMediaSelection([...selection].filter((id) => !removed.has(id)));
  notifyChange(
    photoIds.length === 1
      ? "Removed 1 item from the library"
      : `Removed ${photoIds.length} items from the library`
  );
}
