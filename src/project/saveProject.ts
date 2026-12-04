import { useGalleryStore } from "@/store/useGalleryStore";

import {
  documentDisplayName,
  type SaveStatus,
  useDocumentStore,
} from "./documentStore";
import {
  downloadBlob,
  ensureWritePermission,
  pickProjectSaveLocation,
  supportsFilePickers,
  writeBlob,
} from "./fileAccess";
import { serializeProject } from "./serialize";
import { PROJECT_FILE_EXTENSION } from "./types";

export async function saveProject({ saveAs }: { saveAs: boolean }) {
  const { photos, slides } = useGalleryStore.getState();
  const document = useDocumentStore.getState();
  if (Object.keys(photos).length === 0) return;
  if (document.saveStatus.state === "saving") return;

  const setStatus = (saveStatus: SaveStatus) =>
    useDocumentStore.setState({ saveStatus });
  const suggestedName = `${documentDisplayName(document.fileName)}${PROJECT_FILE_EXTENSION}`;

  try {
    let handle: FileSystemFileHandle | null = null;
    if (supportsFilePickers()) {
      handle = saveAs ? null : document.fileHandle;
      if (handle && !(await ensureWritePermission(handle))) handle = null;
      handle ??= await pickProjectSaveLocation(suggestedName);
      if (!handle) return;
    }

    setStatus({ percentage: 0, state: "saving" });
    const blob = await serializeProject(photos, slides, (p) =>
      setStatus({
        percentage: Math.round((p.current / p.total) * 100),
        state: "saving",
      })
    );
    if (handle) {
      await writeBlob(handle, blob);
    } else {
      downloadBlob(blob, suggestedName);
    }

    const current = useGalleryStore.getState();
    useDocumentStore.setState({
      fileHandle: handle,
      fileName: handle?.name ?? suggestedName,
      isDirty: current.photos !== photos || current.slides !== slides,
      saveStatus: { state: "idle" },
    });
  } catch (error) {
    setStatus({
      error: error instanceof Error ? error.message : "Save failed",
      state: "error",
    });
  }
}
