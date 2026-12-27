import { Button } from "@mariusc23/react/button";
import { Progress } from "@mariusc23/react/progress";
import { Spinner } from "@mariusc23/react/spinner";
import { CheckCircle2, XCircle } from "lucide-react";

import type {
  ExportFormat,
  ExportProgress as ExportProgressType,
} from "@/export/types";

interface ExportProgressProps {
  format: ExportFormat;
  onCancel: () => void;
  progress: ExportProgressType | null;
}

export function ExportProgress({
  format,
  onCancel,
  progress,
}: ExportProgressProps) {
  if (!progress) return null;

  const formatTime = (seconds: null | number): string => {
    if (seconds === null) return "--:--";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const isProject = format === "fcpxml";
  const statusLabels: Record<string, string> = {
    cancelled: "Export cancelled",
    complete: "Export complete!",
    encoding: isProject ? "Packaging project..." : "Finalizing video...",
    error: "Export failed",
    idle: "",
    preparing: "Loading images...",
    rendering: isProject ? "Preparing media..." : "Rendering frames...",
  };

  const isComplete = progress.status === "complete";
  const isError = progress.status === "error";
  const isCancelled = progress.status === "cancelled";
  const isActive = !isComplete && !isError && !isCancelled;

  return (
    <div className="space-y-4 py-4">
      <div className="flex items-center justify-center">
        {isActive && <Spinner aria-hidden className="size-8" />}
        {isComplete && <CheckCircle2 className="text-success size-8" />}
        {(isError || isCancelled) && (
          <XCircle className="text-destructive size-8" />
        )}
      </div>

      <div className="text-center">
        <p className="text-sm font-medium">{statusLabels[progress.status]}</p>
        {progress.error && (
          <p className="text-destructive mt-1 text-sm">{progress.error}</p>
        )}
      </div>

      {isActive && (
        <>
          <Progress aria-label="Export progress" value={progress.percentage} />

          <div className="text-muted-foreground flex justify-between text-xs">
            <span>
              {isProject ? "Image" : "Frame"} {progress.currentFrame} /{" "}
              {progress.totalFrames}
            </span>
            {!isProject && (
              <span>
                {formatTime(progress.estimatedTimeRemaining)} remaining
              </span>
            )}
          </div>

          <div className="flex justify-center">
            <Button onClick={onCancel} size="sm" variant="destructive">
              Cancel Export
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
