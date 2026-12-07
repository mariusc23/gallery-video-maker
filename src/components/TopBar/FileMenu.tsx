import {
  Check,
  ChevronDown,
  CircleAlert,
  FilePlus,
  FileVideo,
  FolderOpen,
  LoaderCircle,
  Save,
} from "lucide-react";
import { useEffect, useState } from "react";

import type { OpenedProjectFile } from "@/components/Project/LoadProjectDialog";

import { MOD_KEY, SHIFT_KEY } from "@/app/keys";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { documentDisplayName, useDocumentStore } from "@/project/documentStore";
import { supportsFilePickers } from "@/project/fileAccess";
import { openRecentProject, useRecentProjects } from "@/project/recentProjects";
import { hasContent } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { formatOpenedAt } from "@/utils/relativeTime";

const MAX_MENU_RECENTS = 5;

const SAVED_NOTICE_MS = 2000;

interface FileMenuProps {
  onNew: () => void;
  onOpen: () => void;
  onOpenRecent: (project: OpenedProjectFile) => void;
  onSave: (options: { saveAs: boolean }) => void;
}

export function FileMenu({
  onNew,
  onOpen,
  onOpenRecent,
  onSave,
}: FileMenuProps) {
  const canSave = useGalleryStore(hasContent);
  const fileName = useDocumentStore((state) => state.fileName);
  const isDirty = useDocumentStore((state) => state.isDirty);
  const saveStatus = useDocumentStore((state) => state.saveStatus);
  const recents = useRecentProjects((state) => state.entries);
  const [openError, setOpenError] = useState<null | string>(null);
  const justSaved = useJustSaved();
  const hasDocument = canSave || fileName !== null;
  const shownRecents = supportsFilePickers()
    ? recents.slice(0, MAX_MENU_RECENTS)
    : [];

  return (
    <div className="flex min-w-0 items-center gap-2">
      {/* Items open dialogs. A modal menu locks pointer events on the body,
          and a dialog that opens while the lock is on keeps it after it
          closes. */}
      <DropdownMenu
        modal={false}
        onOpenChange={(open) => open && setOpenError(null)}
      >
        <DropdownMenuTrigger
          className="hover:bg-accent data-[state=open]:bg-accent focus-visible:ring-ring/50 flex h-8 min-w-0 items-center gap-1.5 rounded-md px-2 text-sm font-medium outline-none focus-visible:ring-2"
          title="Project menu"
        >
          <span className="truncate">{documentDisplayName(fileName)}</span>
          {hasDocument && isDirty && (
            <span
              aria-label="Unsaved changes"
              className="bg-primary size-1.5 shrink-0 rounded-full"
              title="Unsaved changes"
            />
          )}
          <ChevronDown className="text-muted-foreground size-3.5 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuItem disabled={!hasDocument} onSelect={onNew}>
            <FilePlus />
            New project
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onOpen}>
            <FolderOpen />
            Open…
            <DropdownMenuShortcut>{MOD_KEY}O</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!canSave}
            onSelect={() => onSave({ saveAs: false })}
          >
            <Save />
            Save
            <DropdownMenuShortcut>{MOD_KEY}S</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!canSave}
            onSelect={() => onSave({ saveAs: true })}
          >
            <span className="size-4" />
            Save as…
            <DropdownMenuShortcut>
              {SHIFT_KEY}
              {MOD_KEY}S
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          {shownRecents.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Recent projects</DropdownMenuLabel>
              {shownRecents.map((entry) => (
                <DropdownMenuItem
                  key={entry.id}
                  onSelect={() => {
                    openRecentProject(entry).then(onOpenRecent, (error) =>
                      setOpenError(
                        error instanceof Error
                          ? error.message
                          : "Could not open the file"
                      )
                    );
                  }}
                >
                  <FileVideo />
                  <span className="min-w-0 flex-1 truncate">
                    {documentDisplayName(entry.name)}
                  </span>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {formatOpenedAt(entry.openedAt)}
                  </span>
                </DropdownMenuItem>
              ))}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {saveStatus.state === "saving" && (
        <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <LoaderCircle className="size-3.5 animate-spin" />
          Saving {saveStatus.percentage}%
        </span>
      )}
      {justSaved && saveStatus.state === "idle" && (
        <span
          className="text-muted-foreground animate-in fade-in flex items-center gap-1 text-xs"
          role="status"
        >
          <Check className="size-3.5 text-emerald-500" />
          Saved
        </span>
      )}
      {saveStatus.state === "error" && (
        <StatusError message={`Save failed: ${saveStatus.error}`} />
      )}
      {openError && <StatusError message={openError} />}
    </div>
  );
}

function StatusError({ message }: { message: string }) {
  return (
    <span
      className="text-destructive flex min-w-0 items-center gap-1.5 text-xs"
      title={message}
    >
      <CircleAlert className="size-3.5 shrink-0" />
      <span className="truncate">{message}</span>
    </span>
  );
}

function useJustSaved(): boolean {
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useDocumentStore.subscribe((state, previous) => {
      if (
        previous.saveStatus.state !== "saving" ||
        state.saveStatus.state !== "idle"
      ) {
        return;
      }
      setJustSaved(true);
      clearTimeout(timer);
      timer = setTimeout(() => setJustSaved(false), SAVED_NOTICE_MS);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);
  return justSaved;
}
