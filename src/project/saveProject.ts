import { hasContent, pickDocument } from "@/store/history";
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
} from "./fileAccess";
import { rememberRecentProject } from "./recentProjects";
import {
  type SerializeProgress,
  serializeProject,
  serializeProjectTo,
} from "./serialize";
import { PROJECT_FILE_EXTENSION } from "./types";

export async function saveProject({ saveAs }: { saveAs: boolean }) {
  const saved = pickDocument(useGalleryStore.getState());
  const document = useDocumentStore.getState();
  if (!hasContent(saved)) return;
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

    let percentage = 0;
    setStatus({ percentage, state: "saving" });
    const onProgress = ({ current, total }: SerializeProgress) => {
      const next = total > 0 ? Math.round((current / total) * 100) : 100;
      if (next === percentage) return;
      percentage = next;
      setStatus({ percentage, state: "saving" });
    };
    if (handle) {
      await serializeProjectTo(
        await handle.createWritable(),
        saved,
        onProgress
      );
    } else {
      downloadBlob(await serializeProject(saved, onProgress), suggestedName);
    }

    if (handle) {
      rememberRecentProject(handle).catch((error) =>
        console.warn("Could not update recent projects", error)
      );
    }

    useDocumentStore
      .getState()
      .markSaved(saved, handle?.name ?? suggestedName, handle);
  } catch (error) {
    setStatus({
      error: error instanceof Error ? error.message : "Save failed",
      state: "error",
    });
  }
}
