import { Button } from "@mariusc23/react/button";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuShortcut,
  MenuTrigger,
} from "@mariusc23/react/menu";
import { Spinner } from "@mariusc23/react/spinner";
import {
  Check,
  ChevronDown,
  CircleAlert,
  FilePlus,
  FileVideo,
  FolderOpen,
  Save,
} from "lucide-react";
import { useEffect, useState } from "react";

import type { OpenedProjectFile } from "@/components/Project/LoadProjectDialog";

import { MOD_KEY, SHIFT_KEY } from "@/app/keys";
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
      <Menu onOpenChange={(open) => open && setOpenError(null)}>
        <MenuTrigger
          render={
            <Button
              className="aria-expanded:bg-accent min-w-0 shrink px-2"
              size="sm"
              title="Project menu"
              variant="ghost"
            />
          }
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
        </MenuTrigger>
        <MenuContent className="w-72">
          <MenuItem disabled={!hasDocument} onClick={onNew}>
            <FilePlus />
            New project
          </MenuItem>
          <MenuItem onClick={onOpen}>
            <FolderOpen />
            Open…
            <MenuShortcut>{MOD_KEY}O</MenuShortcut>
          </MenuItem>
          <MenuItem
            disabled={!canSave}
            onClick={() => onSave({ saveAs: false })}
          >
            <Save />
            Save
            <MenuShortcut>{MOD_KEY}S</MenuShortcut>
          </MenuItem>
          <MenuItem
            disabled={!canSave}
            onClick={() => onSave({ saveAs: true })}
          >
            <span className="size-4" />
            Save as…
            <MenuShortcut>
              {SHIFT_KEY}
              {MOD_KEY}S
            </MenuShortcut>
          </MenuItem>
          {shownRecents.length > 0 && (
            <>
              <MenuSeparator />
              <MenuGroup>
                <MenuLabel>Recent projects</MenuLabel>
                {shownRecents.map((entry) => (
                  <MenuItem
                    key={entry.id}
                    onClick={() => {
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
                  </MenuItem>
                ))}
              </MenuGroup>
            </>
          )}
        </MenuContent>
      </Menu>

      {saveStatus.state === "saving" && (
        <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <Spinner aria-hidden className="size-3.5" />
          Saving {saveStatus.percentage}%
        </span>
      )}
      {justSaved && saveStatus.state === "idle" && (
        <span
          className="text-muted-foreground flex items-center gap-1 text-xs"
          role="status"
        >
          <Check className="text-success size-3.5" />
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
