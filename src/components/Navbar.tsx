import {
  Download,
  FolderOpen,
  Images,
  Music,
  Redo2,
  Save,
  Undo2,
  Wand2,
} from "lucide-react";

import { ProjectStyleDialog } from "@/components/Captions/ProjectStyleDialog";
import { AspectRatioPicker } from "@/components/Project/AspectRatioPicker";
import { ThemePicker } from "@/components/Themes/ThemePicker";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { UpdateButton } from "@/components/UpdateButton";
import { documentDisplayName, useDocumentStore } from "@/project/documentStore";
import { redo, undo, useHistoryStore } from "@/store/history";
import { hasContent } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

interface NavbarProps {
  onExport: () => void;
  onLoadProject: () => void;
  onMakeVideo: () => void;
  onOpenMediaLibrary: () => void;
  onOpenMusic: () => void;
  onSaveProject: () => void;
}

export function Navbar({
  onExport,
  onLoadProject,
  onMakeVideo,
  onOpenMediaLibrary,
  onOpenMusic,
  onSaveProject,
}: NavbarProps) {
  const hasPhotos = useGalleryStore(
    (state) => Object.keys(state.photos).length > 0
  );
  const uploadProgress = useGalleryStore((state) => state.uploadProgress);
  const musicCount = useGalleryStore((state) => state.audioTracks.length);
  const canSave = useGalleryStore(hasContent);
  const fileName = useDocumentStore((state) => state.fileName);
  const isDirty = useDocumentStore((state) => state.isDirty);
  const saveStatus = useDocumentStore((state) => state.saveStatus);
  const hasDocument = canSave || fileName !== null;

  const progressPercent = uploadProgress
    ? Math.round((uploadProgress.completed / uploadProgress.total) * 100)
    : 0;

  return (
    <nav className="app-titlebar bg-background border-b">
      <div className="flex h-14 items-center gap-4 px-4">
        <h1 className="text-lg font-semibold">Gallery Video Maker</h1>

        {hasDocument && (
          <span className="text-muted-foreground flex items-center gap-1.5 text-sm">
            {documentDisplayName(fileName)}
            {isDirty && (
              <span
                aria-label="Unsaved changes"
                className="bg-muted-foreground h-1.5 w-1.5 rounded-full"
                title="Unsaved changes"
              />
            )}
          </span>
        )}

        {saveStatus.state === "saving" && (
          <span className="text-muted-foreground text-sm">
            Saving… {saveStatus.percentage}%
          </span>
        )}
        {saveStatus.state === "error" && (
          <span className="text-sm text-red-500">
            Save failed: {saveStatus.error}
          </span>
        )}

        {uploadProgress && (
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Progress className="w-32" value={progressPercent} />
              <span className="text-muted-foreground text-sm">
                {uploadProgress.completed}/{uploadProgress.total}
              </span>
            </div>
          </div>
        )}

        <div className="ml-auto flex gap-2">
          <UpdateButton />
          <HistoryButtons />
          <ProjectStyleDialog />
          <AspectRatioPicker />
          <Button
            onClick={onLoadProject}
            size="sm"
            title="Open project (⌘O)"
            variant="ghost"
          >
            <FolderOpen className="mr-2 h-4 w-4" />
            Open
          </Button>
          <Button
            disabled={!canSave}
            onClick={onSaveProject}
            size="sm"
            title="Save (⌘S) · Save as (⇧⌘S)"
            variant="ghost"
          >
            <Save className="mr-2 h-4 w-4" />
            Save
          </Button>
          <ThemePicker />
          <Button
            disabled={!hasPhotos}
            onClick={onMakeVideo}
            title="Make a draft video from the media library"
            variant="outline"
          >
            <Wand2 className="mr-2 h-4 w-4" />
            Make video
          </Button>
          <Button onClick={onOpenMediaLibrary} variant="outline">
            <Images className="mr-2 h-4 w-4" />
            Media Library
          </Button>
          <Button onClick={onOpenMusic} variant="outline">
            <Music className="mr-2 h-4 w-4" />
            Music{musicCount > 0 && ` (${musicCount})`}
          </Button>
          <Button onClick={onExport}>
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>
      </div>
    </nav>
  );
}

function HistoryButtons() {
  const undoLabel = useHistoryStore((state) => state.undoLabel);
  const redoLabel = useHistoryStore((state) => state.redoLabel);
  const undoTitle = undoLabel ? `Undo ${undoLabel} (⌘Z)` : "Nothing to undo";
  const redoTitle = redoLabel ? `Redo ${redoLabel} (⇧⌘Z)` : "Nothing to redo";

  return (
    <div className="flex">
      <span title={undoTitle}>
        <Button
          aria-label={undoTitle}
          disabled={!undoLabel}
          onClick={undo}
          size="icon"
          variant="ghost"
        >
          <Undo2 className="h-4 w-4" />
        </Button>
      </span>
      <span title={redoTitle}>
        <Button
          aria-label={redoTitle}
          disabled={!redoLabel}
          onClick={redo}
          size="icon"
          variant="ghost"
        >
          <Redo2 className="h-4 w-4" />
        </Button>
      </span>
    </div>
  );
}
