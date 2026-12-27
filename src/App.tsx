import { confirm, ConfirmDialog } from "@mariusc23/react/alert-dialog";
import { Toaster } from "@mariusc23/react/toast";
import { TooltipProvider } from "@mariusc23/react/tooltip";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { importFiles } from "@/app/importFiles";
import { launchAction } from "@/app/launch";
import { PANEL_WIDTH, TIMELINE_HEIGHT } from "@/app/panelSizes";
import { useDocumentTitle } from "@/app/useDocumentTitle";
import { useEditorShortcuts } from "@/app/useEditorShortcuts";
import { useFileDrop } from "@/app/useFileDrop";
import { useLaunchQueue } from "@/app/useLaunchQueue";
import { useRecentProjectsSync } from "@/app/useRecentProjectsSync";
import { useShortcuts } from "@/app/useShortcuts";
import { useUndoShortcuts } from "@/app/useUndoShortcuts";
import { useUnsavedChangesWarning } from "@/app/useUnsavedChangesWarning";
import { resizePane, useWorkspace } from "@/app/workspace";
import { MakeVideoDialog } from "@/components/Draft/MakeVideoDialog";
import { Inspector } from "@/components/Editor/Inspector";
import { DropOverlay } from "@/components/Layout/DropOverlay";
import { ErrorBoundary } from "@/components/Layout/ErrorBoundary";
import { ResizeHandle } from "@/components/Layout/ResizeHandle";
import { SideRail } from "@/components/Layout/SideRail";
import { MediaPanel } from "@/components/MediaLibrary/MediaPanel";
import { MusicPanel } from "@/components/Music/MusicPanel";
import { Stage } from "@/components/Preview/Stage";
import {
  LoadProjectDialog,
  type OpenedProjectFile,
} from "@/components/Project/LoadProjectDialog";
import { StylePanel } from "@/components/Themes/StylePanel";
import { Timeline } from "@/components/Timeline/Timeline";
import { TopBar } from "@/components/TopBar/TopBar";
import { startAutosave } from "@/project/autosave";
import { useDocumentStore } from "@/project/documentStore";
import { startNewProject } from "@/project/newProject";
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
  const [pendingProject, setPendingProject] =
    useState<null | OpenedProjectFile>(null);
  const panel = useWorkspace((state) => state.panel);
  const panelWidth = useWorkspace((state) => state.panelWidth);
  const timelineHeight = useWorkspace((state) => state.timelineHeight);
  const panelRef = useRef<HTMLElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const SidePanelContent = panel ? SIDE_PANELS[panel] : null;

  useDocumentTitle();
  useUnsavedChangesWarning();
  useRecentProjectsSync();
  useUndoShortcuts();
  useEditorShortcuts();

  useEffect(() => {
    void startAutosave({ fresh: launchAction !== null });
  }, []);

  const handleLoadProject = useCallback(async () => {
    if (hasContent(useGalleryStore.getState())) {
      const confirmed = await confirm({
        confirmLabel: "Load Project",
        description:
          "Loading a project will replace all current media and slides. Any unsaved changes will be lost.",
        title: "Replace current project?",
      });
      if (!confirmed) {
        setPendingProject(null);
        return;
      }
    }
    setIsLoadDialogOpen(true);
  }, []);

  const handleOpenProjectFile = useCallback(
    (project: OpenedProjectFile) => {
      setPendingProject(project);
      void handleLoadProject();
    },
    [handleLoadProject]
  );

  const handleNewProject = useCallback(async () => {
    const hasUnsavedWork =
      hasContent(useGalleryStore.getState()) &&
      useDocumentStore.getState().isDirty;
    if (hasUnsavedWork) {
      const confirmed = await confirm({
        confirmLabel: "Start new project",
        description:
          "A new project starts with no media, slides or music. Any unsaved changes will be lost, and you cannot undo this.",
        destructive: true,
        title: "Start a new project?",
      });
      if (!confirmed) return;
    }
    startNewProject();
  }, []);

  const handleSaveProject = useCallback(
    ({ saveAs }: { saveAs: boolean }) => void saveProject({ saveAs }),
    []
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
    <TooltipProvider>
      <div className="flex h-dvh flex-col">
        <TopBar
          onExport={() => setIsExportDialogOpen(true)}
          onMakeVideo={() => setIsMakeVideoOpen(true)}
          onNew={() => void handleNewProject()}
          onOpen={handleLoadProject}
          onOpenRecent={handleOpenProjectFile}
          onSave={handleSaveProject}
        />
        <div className="flex min-h-0 flex-1">
          <SideRail />
          {SidePanelContent && (
            <>
              <aside
                className="bg-card flex min-h-0 min-w-60 shrink flex-col border-r"
                ref={panelRef}
                style={{ width: panelWidth }}
              >
                <ErrorBoundary
                  className="flex-1"
                  name={`${panel} panel`}
                  resetKeys={[panel]}
                >
                  <SidePanelContent />
                </ErrorBoundary>
              </aside>
              <ResizeHandle
                label="Resize side panel"
                limits={PANEL_WIDTH}
                onResize={(size) => resizePane("panelWidth", size)}
                orientation="vertical"
                pane={panelRef}
                side="before"
                size={panelWidth}
              />
            </>
          )}
          <ErrorBoundary className="bg-muted min-w-80 flex-1" name="preview">
            <Stage
              onMakeVideo={() => setIsMakeVideoOpen(true)}
              onOpenProject={handleLoadProject}
              onOpenRecent={handleOpenProjectFile}
            />
          </ErrorBoundary>
          <InspectorRegion />
        </div>
        <ResizeHandle
          label="Resize timeline"
          limits={TIMELINE_HEIGHT}
          onResize={(size) => resizePane("timelineHeight", size)}
          orientation="horizontal"
          pane={timelineRef}
          side="after"
          size={timelineHeight}
        />
        {/* The timeline fits its lanes. The stored height is the most it
          can take before it scrolls, so it has no empty space below the
          lanes. */}
        <div
          className="flex shrink-0 flex-col"
          ref={timelineRef}
          style={{ maxHeight: `min(60dvh, ${timelineHeight}px)` }}
        >
          <ErrorBoundary className="bg-card border-t" name="timeline">
            <Timeline />
          </ErrorBoundary>
        </div>
        <Toaster />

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
        <ConfirmDialog />
        <DropOverlay visible={isDraggingFiles} />
      </div>
    </TooltipProvider>
  );
}

function InspectorRegion() {
  const currentSlideId = useGalleryStore((state) => state.currentSlideId);
  return (
    <ErrorBoundary
      className="bg-card w-70 shrink-0 border-l"
      name="inspector"
      resetKeys={[currentSlideId]}
    >
      <Inspector />
    </ErrorBoundary>
  );
}

export default App;
