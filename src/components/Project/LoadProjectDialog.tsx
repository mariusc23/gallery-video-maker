import { CheckCircle2, FolderOpen, Loader2, XCircle } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { pickProjectToOpen, supportsFilePickers } from "@/project/fileAccess";
import { PROJECT_FILE_EXTENSION } from "@/project/types";
import { type ProjectProgress, useProject } from "@/project/useProject";

import { RecentProjectsList } from "./RecentProjectsList";

export interface OpenedProjectFile {
  file: File;
  handle: FileSystemFileHandle | null;
}

interface LoadProjectDialogProps {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  pendingFile?: null | OpenedProjectFile;
}

export function LoadProjectDialog({
  onOpenChange,
  open,
  pendingFile,
}: LoadProjectDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadedPendingFileRef = useRef<null | OpenedProjectFile>(null);
  const { isProcessing, loadProject, progress, resetProgress } = useProject();

  useEffect(() => {
    if (!open || !pendingFile) return;
    if (loadedPendingFileRef.current === pendingFile) return;
    loadedPendingFileRef.current = pendingFile;
    void loadProject(pendingFile.file, pendingFile.handle);
  }, [loadProject, open, pendingFile]);

  const handleChooseFile = async () => {
    if (!supportsFilePickers()) {
      fileInputRef.current?.click();
      return;
    }
    const handle = await pickProjectToOpen();
    if (handle) await loadProject(await handle.getFile(), handle);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await loadProject(file);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = () => {
    if (!isProcessing) {
      resetProgress();
      onOpenChange(false);
    }
  };

  const isSuccess = progress?.status === "success";
  const isError = progress?.status === "error";
  const showResults = isSuccess || isError;

  return (
    <Dialog onOpenChange={handleClose} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5" />
            Open Project
          </DialogTitle>
          <DialogDescription>
            Open a previously saved project file
          </DialogDescription>
        </DialogHeader>

        {!isProcessing && !showResults ? (
          <>
            <input
              accept={`${PROJECT_FILE_EXTENSION},.zip,application/zip`}
              className="hidden"
              onChange={handleFileSelect}
              ref={fileInputRef}
              type="file"
            />
            <RecentProjectsList
              onOpen={({ file, handle }) => loadProject(file, handle)}
            />
            <div className="text-muted-foreground py-4 text-center text-sm">
              Select a {PROJECT_FILE_EXTENSION} project file to open.
            </div>
            <DialogFooter>
              <Button onClick={handleClose} variant="outline">
                Cancel
              </Button>
              <Button onClick={handleChooseFile}>Choose File</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <ProjectProgressDisplay progress={progress} />
            {showResults && (
              <DialogFooter>
                <Button onClick={handleClose}>Close</Button>
              </DialogFooter>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ProjectProgressDisplay({
  progress,
}: {
  progress: null | ProjectProgress;
}) {
  if (!progress) return null;

  const isSuccess = progress.status === "success";
  const isError = progress.status === "error";
  const isActive = !isSuccess && !isError;

  const statusLabels: Record<string, string> = {
    deserializing: "Loading images...",
    error: "Operation failed",
    idle: "",
    success: "Complete!",
  };

  return (
    <div className="space-y-4 py-4">
      <div className="flex items-center justify-center">
        {isActive && <Loader2 className="text-primary h-8 w-8 animate-spin" />}
        {isSuccess && <CheckCircle2 className="h-8 w-8 text-green-500" />}
        {isError && <XCircle className="h-8 w-8 text-red-500" />}
      </div>

      <div className="text-center">
        <p className="text-sm font-medium">{statusLabels[progress.status]}</p>
        {progress.error && (
          <p className="mt-1 text-sm text-red-500">{progress.error}</p>
        )}
      </div>

      {isActive && (
        <>
          <Progress value={progress.percentage} />
          <div className="text-muted-foreground text-center text-xs">
            {progress.current} / {progress.total} images
          </div>
        </>
      )}
    </div>
  );
}
