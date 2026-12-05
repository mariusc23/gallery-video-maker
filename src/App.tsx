import { lazy, Suspense, useCallback, useEffect, useState } from "react";

import { launchAction } from "@/app/launch";
import { useDocumentTitle } from "@/app/useDocumentTitle";
import { useLaunchQueue } from "@/app/useLaunchQueue";
import { useRecentProjectsSync } from "@/app/useRecentProjectsSync";
import { useShortcuts } from "@/app/useShortcuts";
import { useUndoShortcuts } from "@/app/useUndoShortcuts";
import { useUnsavedChangesWarning } from "@/app/useUnsavedChangesWarning";
import { MakeVideoDialog } from "@/components/Draft/MakeVideoDialog";
import { SlideEditor } from "@/components/Editor/SlideEditor";
import { MainLayout } from "@/components/Layout/MainLayout";
import { MediaLibraryDialog } from "@/components/MediaLibrary/MediaLibraryDialog";
import { MusicDialog } from "@/components/Music/MusicDialog";
import { Navbar } from "@/components/Navbar";
import { PreviewPanel } from "@/components/Preview/PreviewPanel";
import { LoadConfirmDialog } from "@/components/Project/LoadConfirmDialog";
import {
  LoadProjectDialog,
  type OpenedProjectFile,
} from "@/components/Project/LoadProjectDialog";
import { TimelineSidebar } from "@/components/Timeline/TimelineSidebar";
import { startAutosave } from "@/project/autosave";
import { saveProject } from "@/project/saveProject";
import { PROJECT_FILE_EXTENSION } from "@/project/types";
import { hasContent } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { isMediaFile } from "@/utils/videoUtils";

const ExportDialog = lazy(() =>
  import("@/components/Export/ExportDialog").then((module) => ({
    default: module.ExportDialog,
  }))
);

function App() {
  const [isMediaLibraryOpen, setIsMediaLibraryOpen] = useState(false);
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [isMusicOpen, setIsMusicOpen] = useState(false);
  const [isMakeVideoOpen, setIsMakeVideoOpen] = useState(false);
  const [isLoadDialogOpen, setIsLoadDialogOpen] = useState(
    launchAction === "open"
  );
  const [isLoadConfirmOpen, setIsLoadConfirmOpen] = useState(false);
  const [pendingProject, setPendingProject] =
    useState<null | OpenedProjectFile>(null);
  const [initialSelectedPhotoIds, setInitialSelectedPhotoIds] = useState<
    string[]
  >([]);

  useDocumentTitle();
  useUnsavedChangesWarning();
  useRecentProjectsSync();
  useUndoShortcuts();

  useEffect(() => {
    void startAutosave({ fresh: launchAction !== null });
  }, []);

  const handleOpenMediaLibrary = () => {
    setInitialSelectedPhotoIds([]);
    setIsMediaLibraryOpen(true);
  };

  const handleOpenMediaLibraryWithPhotos = useCallback((photoIds: string[]) => {
    setInitialSelectedPhotoIds(photoIds);
    setIsMediaLibraryOpen(true);
  }, []);

  const handleLoadProject = useCallback(() => {
    if (hasContent(useGalleryStore.getState())) {
      setIsLoadConfirmOpen(true);
    } else {
      setIsLoadDialogOpen(true);
    }
  }, []);

  const handleSaveProject = useCallback(
    ({ saveAs }: { saveAs: boolean }) => void saveProject({ saveAs }),
    []
  );

  const handleLaunch = useCallback(
    async (handles: readonly FileSystemFileHandle[]) => {
      const projectHandle = handles.find((handle) =>
        handle.name.toLowerCase().endsWith(PROJECT_FILE_EXTENSION)
      );
      if (projectHandle) {
        setPendingProject({
          file: await projectHandle.getFile(),
          handle: projectHandle,
        });
        handleLoadProject();
        return;
      }

      const files = (
        await Promise.all(handles.map((handle) => handle.getFile()))
      ).filter(isMediaFile);
      const photoIds = await useGalleryStore.getState().addPhotos(files);
      if (photoIds.length > 0) handleOpenMediaLibraryWithPhotos(photoIds);
    },
    [handleLoadProject, handleOpenMediaLibraryWithPhotos]
  );

  const handleOpenRecentProject = useCallback(
    (project: OpenedProjectFile) => {
      setPendingProject(project);
      handleLoadProject();
    },
    [handleLoadProject]
  );

  useLaunchQueue(handleLaunch);
  useShortcuts({ open: handleLoadProject, save: handleSaveProject });

  const handleConfirmLoad = () => {
    setIsLoadConfirmOpen(false);
    setIsLoadDialogOpen(true);
  };

  return (
    <div className="flex h-screen flex-col">
      <Navbar
        onExport={() => setIsExportDialogOpen(true)}
        onLoadProject={handleLoadProject}
        onMakeVideo={() => setIsMakeVideoOpen(true)}
        onOpenMediaLibrary={handleOpenMediaLibrary}
        onOpenMusic={() => setIsMusicOpen(true)}
        onSaveProject={() => handleSaveProject({ saveAs: false })}
      />
      <MainLayout
        editor={<SlideEditor />}
        preview={<PreviewPanel />}
        timeline={
          <TimelineSidebar
            onOpenMediaLibraryWithPhotos={handleOpenMediaLibraryWithPhotos}
            onOpenRecentProject={handleOpenRecentProject}
          />
        }
      />
      <MediaLibraryDialog
        initialSelectedPhotoIds={initialSelectedPhotoIds}
        onOpenChange={setIsMediaLibraryOpen}
        open={isMediaLibraryOpen}
      />
      <MusicDialog onOpenChange={setIsMusicOpen} open={isMusicOpen} />
      {isMakeVideoOpen && (
        <MakeVideoDialog onOpenChange={setIsMakeVideoOpen} open />
      )}
      {isExportDialogOpen && (
        <Suspense>
          <ExportDialog onOpenChange={setIsExportDialogOpen} open />
        </Suspense>
      )}
      <LoadProjectDialog
        onOpenChange={(open) => {
          setIsLoadDialogOpen(open);
          if (!open) setPendingProject(null);
        }}
        open={isLoadDialogOpen}
        pendingFile={pendingProject}
      />
      <LoadConfirmDialog
        onCancel={() => {
          setIsLoadConfirmOpen(false);
          setPendingProject(null);
        }}
        onConfirm={handleConfirmLoad}
        open={isLoadConfirmOpen}
      />
    </div>
  );
}

export default App;
