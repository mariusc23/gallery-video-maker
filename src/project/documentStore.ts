import { create } from "zustand";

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
  saveStatus: SaveStatus;
}

export const useDocumentStore = create<DocumentStore>((set) => ({
  exportPercentage: null,
  fileHandle: null,
  fileName: null,
  isAutosaveCurrent: false,
  isDirty: false,
  markOpened: (fileName, fileHandle) =>
    set({ fileHandle, fileName, isDirty: false }),
  saveStatus: { state: "idle" },
}));

useGalleryStore.subscribe((state, previous) => {
  if (state.photos !== previous.photos || state.slides !== previous.slides) {
    useDocumentStore.setState({ isAutosaveCurrent: false, isDirty: true });
  }
});

export function documentDisplayName(fileName: null | string): string {
  return fileName?.replace(/\.(gallery|zip)$/i, "") || "Untitled";
}
