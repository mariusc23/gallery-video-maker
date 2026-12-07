import {
  Download,
  GalleryHorizontalEnd,
  Keyboard,
  Redo2,
  Undo2,
  WandSparkles,
} from "lucide-react";

import type { OpenedProjectFile } from "@/components/Project/LoadProjectDialog";

import { MOD_KEY, SHIFT_KEY } from "@/app/keys";
import { openShortcuts } from "@/app/shortcutList";
import { Button } from "@/components/ui/button";
import { UpdateButton } from "@/components/UpdateButton";
import { redo, undo, useHistoryStore } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

import { ColorSchemeMenu } from "./ColorSchemeMenu";
import { FileMenu } from "./FileMenu";
import { ShortcutsDialog } from "./ShortcutsDialog";

interface TopBarProps {
  onExport: () => void;
  onMakeVideo: () => void;
  onNew: () => void;
  onOpen: () => void;
  onOpenRecent: (project: OpenedProjectFile) => void;
  onSave: (options: { saveAs: boolean }) => void;
}

export function TopBar({
  onExport,
  onMakeVideo,
  onNew,
  onOpen,
  onOpenRecent,
  onSave,
}: TopBarProps) {
  const hasMedia = useGalleryStore(
    (state) => Object.keys(state.photos).length > 0
  );
  const hasSlides = useGalleryStore((state) => state.slides.length > 0);

  return (
    <header className="app-titlebar bg-background flex h-12 shrink-0 items-center gap-1 border-b px-3">
      <div
        aria-hidden
        className="from-primary mr-1 flex size-7 shrink-0 items-center justify-center rounded-lg bg-linear-to-br to-fuchsia-500 text-white shadow-sm"
        title="Gallery Video Maker"
      >
        <GalleryHorizontalEnd className="size-4" />
      </div>
      <FileMenu
        onNew={onNew}
        onOpen={onOpen}
        onOpenRecent={onOpenRecent}
        onSave={onSave}
      />
      <div className="bg-border mx-1 h-5 w-px shrink-0" />
      <HistoryButtons />

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <UpdateButton />
        <Button
          aria-label="Keyboard shortcuts (?)"
          onClick={openShortcuts}
          size="icon-sm"
          title="Keyboard shortcuts (?)"
          variant="ghost"
        >
          <Keyboard />
        </Button>
        <ColorSchemeMenu />
        <Button
          disabled={!hasMedia}
          onClick={onMakeVideo}
          size="sm"
          title={
            hasMedia
              ? "Build a draft video from the whole media library"
              : "Add photos or videos first"
          }
          variant="outline"
        >
          <WandSparkles />
          Make video
        </Button>
        <Button
          disabled={!hasSlides}
          onClick={onExport}
          size="sm"
          title={
            hasSlides
              ? "Export a video or Final Cut project"
              : "Add slides first"
          }
        >
          <Download />
          Export
        </Button>
      </div>
      <ShortcutsDialog />
    </header>
  );
}

function HistoryButtons() {
  const undoLabel = useHistoryStore((state) => state.undoLabel);
  const redoLabel = useHistoryStore((state) => state.redoLabel);
  const undoTitle = undoLabel
    ? `Undo ${undoLabel} (${MOD_KEY}Z)`
    : "Nothing to undo";
  const redoTitle = redoLabel
    ? `Redo ${redoLabel} (${SHIFT_KEY}${MOD_KEY}Z)`
    : "Nothing to redo";

  return (
    <div className="flex">
      <span title={undoTitle}>
        <Button
          aria-label={undoTitle}
          disabled={!undoLabel}
          onClick={undo}
          size="icon-sm"
          variant="ghost"
        >
          <Undo2 />
        </Button>
      </span>
      <span title={redoTitle}>
        <Button
          aria-label={redoTitle}
          disabled={!redoLabel}
          onClick={redo}
          size="icon-sm"
          variant="ghost"
        >
          <Redo2 />
        </Button>
      </span>
    </div>
  );
}
