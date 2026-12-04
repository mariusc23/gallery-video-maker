import { create } from "zustand";

import type { GalleryDocument } from "@/store/history";

import { useGalleryStore } from "@/store/useGalleryStore";

export type SaveStatus =
  | { error: string; state: "error" }
  | { percentage: number; state: "saving" }
  | { state: "idle" };

interface DocumentStore {
  exportPercentage: null | number;
  fileHandle: FileSystemFileHandle | null;
  fileName: null | string;
  isAutosaveCurrent: boolean;
  isDirty: boolean;
  markOpened: (
    fileName: null | string,
    handle: FileSystemFileHandle | null
  ) => void;
  markRestored: (restored: {
    fileHandle: FileSystemFileHandle | null;
    fileName: null | string;
    isDirty: boolean;
  }) => void;
  markSaved: (
    saved: GalleryDocument,
    fileName: string,
    handle: FileSystemFileHandle | null
  ) => void;
  savedDocument: GalleryDocument | null;
  saveStatus: SaveStatus;
}

function currentDocument(): GalleryDocument {
  const { photos, slides } = useGalleryStore.getState();
  return { photos, slides };
}

function isUnsaved(saved: GalleryDocument | null): boolean {
  const { photos, slides } = useGalleryStore.getState();
  return saved?.photos !== photos || saved.slides !== slides;
}

export const useDocumentStore = create<DocumentStore>((set) => ({
  exportPercentage: null,
  fileHandle: null,
  fileName: null,
  isAutosaveCurrent: false,
  isDirty: false,
  markOpened: (fileName, fileHandle) =>
    set({
      fileHandle,
      fileName,
      isDirty: false,
      savedDocument: currentDocument(),
    }),
  markRestored: ({ fileHandle, fileName, isDirty }) =>
    set({
      fileHandle,
      fileName,
      isAutosaveCurrent: true,
      isDirty,
      savedDocument: isDirty ? null : currentDocument(),
    }),
  markSaved: (savedDocument, fileName, fileHandle) =>
    set({
      fileHandle,
      fileName,
      isDirty: isUnsaved(savedDocument),
      savedDocument,
      saveStatus: { state: "idle" },
    }),
  savedDocument: currentDocument(),
  saveStatus: { state: "idle" },
}));

useGalleryStore.subscribe((state, previous) => {
  if (state.photos !== previous.photos || state.slides !== previous.slides) {
    useDocumentStore.setState((document) => ({
      isAutosaveCurrent: false,
      isDirty: isUnsaved(document.savedDocument),
    }));
  }
});

export function documentDisplayName(fileName: null | string): string {
  return fileName?.replace(/\.(gallery|zip)$/i, "") || "Untitled";
}
