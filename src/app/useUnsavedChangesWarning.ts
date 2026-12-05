import { useEffect } from "react";

import { useDocumentStore } from "@/project/documentStore";
import { hasContent } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

export function hasUnprotectedChanges(): boolean {
  const { isAutosaveCurrent, isDirty } = useDocumentStore.getState();
  return (
    hasContent(useGalleryStore.getState()) && isDirty && !isAutosaveCurrent
  );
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
