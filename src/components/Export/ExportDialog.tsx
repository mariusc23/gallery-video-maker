import { AlertCircle, Video } from "lucide-react";
import { useState } from "react";

import type { ExportPreset, PresetCheck } from "@/export/presets";
import type { AspectRatioId } from "@/types";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { aspectLabel } from "@/data/aspectRatios";
import {
  defaultExportName,
  exportFileName,
  formatBytes,
  formatDuration,
  projectMediaBytes,
  videoBytesAtMost,
} from "@/export/exportSummary";
import { checkPreset, EXPORT_PRESETS, findPreset } from "@/export/presets";
import {
  AUDIO_BITRATE,
  exportConfig,
  type ExportFormat,
  type ExportFps,
  type ExportResolution,
  FORMAT_OPTIONS,
  FPS_OPTIONS,
  RESOLUTION_CONFIGS,
  resolutionFor,
} from "@/export/types";
import { useExport } from "@/export/useExport";
import { useVideoContainer } from "@/export/useVideoContainer";
import { useDocumentStore } from "@/project/documentStore";
import {
  pickVideoSaveLocation,
  supportsSavePicker,
} from "@/project/fileAccess";
import { useGalleryStore } from "@/store/useGalleryStore";

import { ExportProgress } from "./ExportProgress";

interface ExportDialogProps {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

interface PresetSummaryProps {
  check: PresetCheck;
  onSwitchFrame: () => void;
  preset: ExportPreset;
  projectAspect: AspectRatioId;
}

export function ExportDialog({ onOpenChange, open }: ExportDialogProps) {
  const [format, setFormat] = useState<ExportFormat>("video");
  const [resolution, setResolution] = useState<ExportResolution>("1080p");
  const [fps, setFps] = useState<ExportFps>(30);
  const [presetId, setPresetId] = useState("custom");
  const [includePulse, setIncludePulse] = useState(true);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);
  const [name, setName] = useState(() =>
    defaultExportName(useDocumentStore.getState().fileName)
  );
  const slideCount = useGalleryStore((state) => state.slides.length);
  const hasMusic = useGalleryStore((state) => state.audioTracks.length > 0);
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const changeFrame = useGalleryStore((state) => state.changeFrame);
  const hasBeatPulse = useGalleryStore(
    (state) =>
      state.settings.beatPulse > 0 &&
      state.audioTracks.some((track) => (track.beats?.length ?? 0) > 0)
  );
  const durationSeconds = useGalleryStore(
    (state) =>
      state.slides.reduce((sum, slide) => sum + slide.duration, 0) / state.fps
  );
  const preset = format === "video" ? findPreset(presetId) : undefined;
  const check = preset
    ? checkPreset(preset, { aspectRatio, durationSeconds }, AUDIO_BITRATE)
    : undefined;
  const chosenResolution = preset?.resolution ?? resolution;
  const chosenFps = preset?.fps ?? fps;
  const {
    cancelExport,
    canExport,
    isExporting,
    progress,
    resetProgress,
    result,
    startExport,
  } = useExport();
  const estimate = useGalleryStore((state) =>
    format === "fcpxml"
      ? `about ${formatBytes(
          projectMediaBytes(state.slides, state.photos, state.audioTracks)
        )}`
      : `up to about ${formatBytes(
          videoBytesAtMost(
            exportConfig({
              aspectRatio,
              fps: chosenFps,
              maxBitrate: check?.maxBitrate,
              resolution: chosenResolution,
            }).bitrate,
            hasMusic ? AUDIO_BITRATE : 0,
            durationSeconds
          )
        )}`
  );
  const container = useVideoContainer(
    open && format === "video"
      ? {
          aspectRatio,
          fps: chosenFps,
          maxBitrate: check?.maxBitrate,
          resolution: chosenResolution,
        }
      : null
  );
  const extension =
    format === "fcpxml"
      ? ".fcpxmld.zip"
      : container?.format === "webm"
        ? ".webm"
        : ".mp4";

  const handleExport = () => {
    const video =
      format === "video" && container !== undefined
        ? {
            container,
            location:
              container && supportsSavePicker()
                ? pickVideoSaveLocation(
                    exportFileName(name, container.format),
                    container.format
                  )
                : null,
          }
        : undefined;
    void startExport(
      format,
      chosenResolution,
      chosenFps,
      {
        maxBitrate: check?.maxBitrate,
        omitFinalCutPulse: !includePulse,
      },
      name,
      video
    );
  };

  const handleClose = () => {
    resetProgress();
    onOpenChange(false);
  };

  // An export can take minutes, so Esc or the close button must not stop it
  // without a question.
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) return;
    if (isExporting) setIsCancelConfirmOpen(true);
    else handleClose();
  };

  const isComplete = progress?.status === "complete";
  const isError = progress?.status === "error";
  const isCancelled = progress?.status === "cancelled";
  const showResults = isComplete || isError || isCancelled;

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent
        className="sm:max-w-md"
        onInteractOutside={(event) => {
          if (isExporting) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Video className="h-5 w-5" />
            Export
          </DialogTitle>
          <DialogDescription>
            {format === "fcpxml"
              ? "Create a Final Cut Pro project with the original photos and videos"
              : "Choose your export settings and render the video"}{" "}
            ({aspectLabel(aspectRatio)} frame)
          </DialogDescription>
        </DialogHeader>

        {!isExporting && !showResults ? (
          <>
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Format</label>
                <Select
                  onValueChange={(v) => setFormat(v as ExportFormat)}
                  value={format}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FORMAT_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {format === "fcpxml" && hasBeatPulse && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Beat pulse</label>
                  <div className="flex gap-2">
                    <Button
                      aria-pressed={includePulse}
                      className="flex-1"
                      onClick={() => setIncludePulse(true)}
                      size="sm"
                      variant={includePulse ? "default" : "outline"}
                    >
                      Include as keyframes
                    </Button>
                    <Button
                      aria-pressed={!includePulse}
                      className="flex-1"
                      onClick={() => setIncludePulse(false)}
                      size="sm"
                      variant={includePulse ? "outline" : "default"}
                    >
                      Leave out
                    </Button>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    Each slide gets scale keyframes on the beats. Leave the
                    pulse out to add your own effects in Final Cut.
                  </p>
                </div>
              )}

              {format === "video" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Made for</label>
                  <Select onValueChange={setPresetId} value={presetId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="custom">Custom settings</SelectItem>
                      {EXPORT_PRESETS.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {preset && check && (
                <PresetSummary
                  check={check}
                  onSwitchFrame={() => changeFrame(preset.aspectRatio, true)}
                  preset={preset}
                  projectAspect={aspectRatio}
                />
              )}

              {!preset && (
                <>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Resolution</label>
                    <Select
                      onValueChange={(v) =>
                        setResolution(v as ExportResolution)
                      }
                      value={resolution}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(
                          Object.keys(RESOLUTION_CONFIGS) as ExportResolution[]
                        ).map((key) => {
                          const config = resolutionFor(key, aspectRatio);
                          return (
                            <SelectItem key={key} value={key}>
                              {config.label} ({config.width}×{config.height})
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Frame Rate</label>
                    <Select
                      onValueChange={(v) => setFps(Number(v) as ExportFps)}
                      value={String(fps)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FPS_OPTIONS.map((option) => (
                          <SelectItem
                            key={option.value}
                            value={String(option.value)}
                          >
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}

              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="export-name">
                  File name
                </label>
                <div className="flex items-center gap-1.5">
                  <Input
                    className="min-w-0 flex-1"
                    id="export-name"
                    onChange={(event) => setName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && canExport) handleExport();
                    }}
                    spellCheck={false}
                    value={name}
                  />
                  <span className="text-muted-foreground shrink-0 text-sm">
                    {extension}
                  </span>
                </div>
              </div>

              {canExport && (
                <p className="text-muted-foreground text-xs tabular-nums">
                  {formatDuration(durationSeconds)} ·{" "}
                  {slideCount === 1 ? "1 slide" : `${slideCount} slides`} ·{" "}
                  {estimate}
                </p>
              )}

              {!canExport && (
                <div className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400">
                  <AlertCircle className="h-4 w-4" />
                  Add slides before exporting
                </div>
              )}
            </div>

            <DialogFooter>
              <Button onClick={handleClose} variant="outline">
                Cancel
              </Button>
              <Button disabled={!canExport} onClick={handleExport}>
                Start Export
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <ExportProgress
              format={format}
              onCancel={cancelExport}
              progress={progress}
            />
            {isComplete && result && (
              <p className="text-muted-foreground -mt-2 text-center text-sm break-all">
                {result.fileName} · {formatBytes(result.size)}
              </p>
            )}
            {showResults && (
              <DialogFooter>
                <Button onClick={resetProgress} variant="outline">
                  {isComplete ? "Export another format" : "Back to settings"}
                </Button>
                <Button onClick={handleClose}>Close</Button>
              </DialogFooter>
            )}
          </>
        )}
      </DialogContent>
      <AlertDialog
        onOpenChange={setIsCancelConfirmOpen}
        open={isCancelConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop the export?</AlertDialogTitle>
            <AlertDialogDescription>
              The export is not finished. If you stop it now, you lose the work
              done so far.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep exporting</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => {
                cancelExport();
                handleClose();
              }}
            >
              Stop export
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

function PresetSummary({
  check,
  onSwitchFrame,
  preset,
  projectAspect,
}: PresetSummaryProps) {
  const size = resolutionFor(preset.resolution, projectAspect);
  return (
    <div className="bg-muted/50 space-y-2 rounded-lg border p-3 text-sm">
      <p>
        {size.width}×{size.height} at {preset.fps} fps
        {check.maxBitrate &&
          !check.sizeNote &&
          `, kept under ${Math.round(preset.maxBytes! / (1024 * 1024))} MB`}
      </p>
      {check.frameMismatch && (
        <div className="flex items-center justify-between gap-3 text-amber-700 dark:text-amber-400">
          <span>
            {preset.label} expects a {aspectLabel(preset.aspectRatio)} frame.
          </span>
          <Button onClick={onSwitchFrame} size="sm" variant="outline">
            Switch frame
          </Button>
        </div>
      )}
      {check.sizeNote && (
        <p className="text-amber-700 dark:text-amber-400">{check.sizeNote}</p>
      )}
      {check.lengthNote && (
        <p className="text-amber-700 dark:text-amber-400">{check.lengthNote}</p>
      )}
    </div>
  );
}
