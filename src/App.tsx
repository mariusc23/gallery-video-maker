import { lazy, Suspense, useCallback, useEffect, useState } from "react";

import { importFiles } from "@/app/importFiles";
import { launchAction } from "@/app/launch";
import { useDocumentTitle } from "@/app/useDocumentTitle";
import { useEditorShortcuts } from "@/app/useEditorShortcuts";
import { useFileDrop } from "@/app/useFileDrop";
import { useLaunchQueue } from "@/app/useLaunchQueue";
import { useRecentProjectsSync } from "@/app/useRecentProjectsSync";
import { useShortcuts } from "@/app/useShortcuts";
import { useUndoShortcuts } from "@/app/useUndoShortcuts";
import { useUnsavedChangesWarning } from "@/app/useUnsavedChangesWarning";
import { useWorkspace } from "@/app/workspace";
import { MakeVideoDialog } from "@/components/Draft/MakeVideoDialog";
import { Inspector } from "@/components/Editor/Inspector";
import { DropOverlay } from "@/components/Layout/DropOverlay";
import { SideRail } from "@/components/Layout/SideRail";
import { MediaPanel } from "@/components/MediaLibrary/MediaPanel";
import { MusicPanel } from "@/components/Music/MusicPanel";
import { Stage } from "@/components/Preview/Stage";
import { LoadConfirmDialog } from "@/components/Project/LoadConfirmDialog";
import {
  LoadProjectDialog,
  type OpenedProjectFile,
} from "@/components/Project/LoadProjectDialog";
import { StylePanel } from "@/components/Themes/StylePanel";
import { Timeline } from "@/components/Timeline/Timeline";
import { TopBar } from "@/components/TopBar/TopBar";
import { startAutosave } from "@/project/autosave";
import { saveProject } from "@/project/saveProject";
import { PROJECT_FILE_EXTENSION } from "@/project/types";
import { hasContent } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

const ExportDialog = lazy(() =>
  import("@/components/Export/ExportDialog").then((module) => ({
    default: module.ExportDialog,
  }))
);

const SIDE_PANELS = {
  media: MediaPanel,
  music: MusicPanel,
  style: StylePanel,
};

function App() {
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [isMakeVideoOpen, setIsMakeVideoOpen] = useState(false);
  const [isLoadDialogOpen, setIsLoadDialogOpen] = useState(
    launchAction === "open"
  );
  const [isLoadConfirmOpen, setIsLoadConfirmOpen] = useState(false);
  const [pendingProject, setPendingProject] =
    useState<null | OpenedProjectFile>(null);
  const panel = useWorkspace((state) => state.panel);
  const SidePanelContent = panel ? SIDE_PANELS[panel] : null;

  useDocumentTitle();
  useUnsavedChangesWarning();
  useRecentProjectsSync();
  useUndoShortcuts();
  useEditorShortcuts();

  useEffect(() => {
    void startAutosave({ fresh: launchAction !== null });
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

  const handleOpenProjectFile = useCallback(
    (project: OpenedProjectFile) => {
      setPendingProject(project);
      handleLoadProject();
    },
    [handleLoadProject]
  );

  const handleDroppedProject = useCallback(
    (file: File) => handleOpenProjectFile({ file, handle: null }),
    [handleOpenProjectFile]
  );

  const handleLaunch = useCallback(
    async (handles: readonly FileSystemFileHandle[]) => {
      const projectHandle = handles.find((handle) =>
        handle.name.toLowerCase().endsWith(PROJECT_FILE_EXTENSION)
      );
      if (projectHandle) {
        handleOpenProjectFile({
          file: await projectHandle.getFile(),
          handle: projectHandle,
        });
        return;
      }
      await importFiles(
        await Promise.all(handles.map((handle) => handle.getFile()))
      );
    },
    [handleOpenProjectFile]
  );

  useLaunchQueue(handleLaunch);
  useShortcuts({ open: handleLoadProject, save: handleSaveProject });
  const isDraggingFiles = useFileDrop(handleDroppedProject);

  return (
    <div className="flex h-dvh flex-col">
      <TopBar
        onExport={() => setIsExportDialogOpen(true)}
        onMakeVideo={() => setIsMakeVideoOpen(true)}
        onOpen={handleLoadProject}
        onOpenRecent={handleOpenProjectFile}
        onSave={handleSaveProject}
      />
      <div className="flex min-h-0 flex-1">
        <SideRail />
        {SidePanelContent && (
          <aside className="bg-panel flex min-h-0 w-80 shrink-0 flex-col border-r">
            <SidePanelContent />
          </aside>
        )}
        <Stage
          onMakeVideo={() => setIsMakeVideoOpen(true)}
          onOpenProject={handleLoadProject}
          onOpenRecent={handleOpenProjectFile}
        />
        <Inspector />
      </div>
      <Timeline />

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
        onConfirm={() => {
          setIsLoadConfirmOpen(false);
          setIsLoadDialogOpen(true);
        }}
        open={isLoadConfirmOpen}
      />
      <DropOverlay visible={isDraggingFiles} />
    </div>
  );
}

export default App;
