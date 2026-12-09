import type { GalleryDocument } from "@/store/history";

import { replaceDocument } from "@/store/history";

import { openSessionMedia } from "./autosave";
import {
  type DeserializeProgress,
  deserializeProject,
  type KeepMedia,
} from "./deserialize";
import { useDocumentStore } from "./documentStore";
import { supportsFilePickers } from "./fileAccess";
import { isQuotaExceeded } from "./storageSpace";

// A project can be larger than the memory of the page, so its media is not
// read on open. The media goes, in this order of preference:
// 1. Into the autosave session, on disk.
// 2. Into memory, if a save can replace the project file through a file
//    handle, because the browser cannot read a slice of a replaced file.
// 3. Nowhere: it stays a slice of the project file, which this browser can
//    not replace.
export async function openProject(
  file: File,
  handle: FileSystemFileHandle | null,
  onProgress?: (progress: DeserializeProgress) => void
): Promise<GalleryDocument> {
  const session = await openSessionMedia();
  const fallback: KeepMedia = supportsFilePickers()
    ? async (_, data, name, type) =>
        new File([await data.arrayBuffer()], name, { type })
    : async (_, data, name, type) => new File([data], name, { type });
  const keepMedia: KeepMedia = async (...media) => {
    if (!session) return fallback(...media);
    try {
      return await session.keep(...media);
    } catch (error) {
      if (!isQuotaExceeded(error)) throw error;
      return fallback(...media);
    }
  };

  try {
    const loaded = await deserializeProject(file, onProgress, keepMedia);
    replaceDocument(loaded);
    session?.adopt();
    useDocumentStore.getState().markOpened(file.name, handle);
    return loaded;
  } catch (error) {
    await session?.discard().catch(() => {});
    throw error;
  }
}
