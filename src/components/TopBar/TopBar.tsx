import { Button } from "@mariusc23/react/button";
import { IconButton } from "@mariusc23/react/icon-button";
import { Separator } from "@mariusc23/react/separator";
import { ThemeSwitch } from "@mariusc23/react/theme-switch";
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
import { UpdateButton } from "@/components/UpdateButton";
import { redo, undo, useHistoryStore } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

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
        className="bg-primary text-primary-foreground mr-1 flex size-7 shrink-0 items-center justify-center rounded-md"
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
      <Separator className="mx-1 my-auto h-5" orientation="vertical" />
      <HistoryButtons />

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <UpdateButton />
        <IconButton
          className="max-sm:hidden"
          label="Keyboard shortcuts (?)"
          onClick={openShortcuts}
        >
          <Keyboard />
        </IconButton>
        <ThemeSwitch aria-label="Appearance" />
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
          <span className="max-sm:sr-only">Make video</span>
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
          <span className="max-sm:sr-only">Export</span>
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
      <IconButton disabled={!undoLabel} label={undoTitle} onClick={undo}>
        <Undo2 />
      </IconButton>
      <IconButton disabled={!redoLabel} label={redoTitle} onClick={redo}>
        <Redo2 />
      </IconButton>
    </div>
  );
}
