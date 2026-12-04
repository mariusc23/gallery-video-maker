import { useEffect } from "react";

import { useDocumentStore } from "@/project/documentStore";
import { useGalleryStore } from "@/store/useGalleryStore";

export function hasUnprotectedChanges(): boolean {
  const { isAutosaveCurrent, isDirty } = useDocumentStore.getState();
  const hasPhotos = Object.keys(useGalleryStore.getState().photos).length > 0;
  return hasPhotos && isDirty && !isAutosaveCurrent;
}

export function useUnsavedChangesWarning(): void {
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasUnprotectedChanges()) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);
}
