import { confirm } from "@mariusc23/react/alert-dialog";

import { useGalleryStore } from "@/store/useGalleryStore";

import { notifyChange } from "./notify";
import { setMediaSelection, useWorkspace } from "./workspace";

// Media that no slide uses goes at once, because Undo brings it back. Media on
// slides asks first, because the slides change too.
export async function requestMediaRemoval(photoIds: string[]): Promise<void> {
  if (photoIds.length === 0) return;
  const slideCount = slidesUsing(photoIds);
  if (slideCount > 0) {
    const isOne = photoIds.length === 1;
    const confirmed = await confirm({
      confirmLabel: "Remove",
      description: `${slideCount === 1 ? "1 slide uses" : `${slideCount} slides use`} ${isOne ? "it" : "them"}. The media also goes from those slides, and a slide with nothing left on it is deleted. You can undo this.`,
      destructive: true,
      title: `Remove ${isOne ? "this item" : `${photoIds.length} items`} from the library?`,
    });
    if (!confirmed) return;
  }
  removeMedia(photoIds);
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

function slidesUsing(photoIds: string[]): number {
  const ids = new Set(photoIds);
  return useGalleryStore
    .getState()
    .slides.filter((slide) => slide.photoIds.some((id) => ids.has(id))).length;
}
