import { Alert, AlertDescription, AlertTitle } from "@mariusc23/react/alert";
import { confirm } from "@mariusc23/react/alert-dialog";
import { Button } from "@mariusc23/react/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@mariusc23/react/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@mariusc23/react/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mariusc23/react/select";
import { AlertCircle } from "lucide-react";
import { useState } from "react";

import type { ExportPreset, PresetCheck } from "@/export/presets";
import type { AspectRatioId } from "@/types";

import { OptionSwitch } from "@/components/Layout/OptionSwitch";
import { Field, FieldGroup, Hint } from "@/components/Layout/Panel";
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

const PRESET_OPTIONS = [
  { label: "Custom settings", value: "custom" },
  ...EXPORT_PRESETS.map(({ id, label }) => ({ label, value: id })),
];

const PULSE_OPTIONS = [
  { label: "Include as keyframes", value: "include" },
  { label: "Leave out", value: "omit" },
];

export function ExportDialog({ onOpenChange, open }: ExportDialogProps) {
  const [format, setFormat] = useState<ExportFormat>("video");
  const [resolution, setResolution] = useState<ExportResolution>("1080p");
  const [fps, setFps] = useState<ExportFps>(30);
  const [presetId, setPresetId] = useState("custom");
  const [includePulse, setIncludePulse] = useState(true);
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
  const resolutionOptions = (
    Object.keys(RESOLUTION_CONFIGS) as ExportResolution[]
  ).map((value) => {
    const { height, label, width } = resolutionFor(value, aspectRatio);
    return { label: `${label} (${width}×${height})`, value };
  });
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
  const handleOpenChange = async (
    nextOpen: boolean,
    { reason }: { reason: string }
  ) => {
    if (nextOpen || (isExporting && reason === "outside-press")) return;
    if (isExporting) {
      const confirmed = await confirm({
        cancelLabel: "Keep exporting",
        confirmLabel: "Stop export",
        description:
          "The export is not finished. If you stop it now, you lose the work done so far.",
        destructive: true,
        title: "Stop the export?",
      });
      if (!confirmed) return;
      cancelExport();
    }
    handleClose();
  };

  const isComplete = progress?.status === "complete";
  const isError = progress?.status === "error";
  const isCancelled = progress?.status === "cancelled";
  const showResults = isComplete || isError || isCancelled;

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export</DialogTitle>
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
              <Field label="Format">
                <Select
                  items={FORMAT_OPTIONS}
                  onValueChange={(value) => value && setFormat(value)}
                  value={format}
                >
                  <SelectTrigger className="w-full">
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
              </Field>

              {format === "fcpxml" && hasBeatPulse && (
                <FieldGroup label="Beat pulse">
                  <OptionSwitch
                    aria-label="Beat pulse"
                    onChange={(value) => setIncludePulse(value === "include")}
                    options={PULSE_OPTIONS}
                    value={includePulse ? "include" : "omit"}
                  />
                  <Hint>
                    Each slide gets scale keyframes on the beats. Leave the
                    pulse out to add your own effects in Final Cut.
                  </Hint>
                </FieldGroup>
              )}

              {format === "video" && (
                <Field label="Made for">
                  <Select
                    items={PRESET_OPTIONS}
                    onValueChange={(value) => value && setPresetId(value)}
                    value={presetId}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRESET_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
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
                  <Field label="Resolution">
                    <Select
                      items={resolutionOptions}
                      onValueChange={(value) => value && setResolution(value)}
                      value={resolution}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {resolutionOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field label="Frame rate">
                    <Select
                      items={FPS_OPTIONS}
                      onValueChange={(value) => value && setFps(value)}
                      value={fps}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FPS_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </>
              )}

              <Field label="File name">
                <InputGroup>
                  <InputGroupInput
                    onChange={(event) => setName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && canExport) handleExport();
                    }}
                    spellCheck={false}
                    value={name}
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupText>{extension}</InputGroupText>
                  </InputGroupAddon>
                </InputGroup>
              </Field>

              {canExport ? (
                <p className="text-muted-foreground text-xs tabular-nums">
                  {formatDuration(durationSeconds)} ·{" "}
                  {slideCount === 1 ? "1 slide" : `${slideCount} slides`} ·{" "}
                  {estimate}
                </p>
              ) : (
                <Alert variant="warning">
                  <AlertCircle />
                  <AlertTitle>Add slides before exporting</AlertTitle>
                </Alert>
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
  const warnings = [
    check.frameMismatch &&
      `${preset.label} expects a ${aspectLabel(preset.aspectRatio)} frame.`,
    check.sizeNote,
    check.lengthNote,
  ].filter((warning) => typeof warning === "string");
  return (
    <Alert variant={warnings.length > 0 ? "warning" : "default"}>
      <AlertTitle>
        {size.width}×{size.height} at {preset.fps} fps
        {check.maxBitrate &&
          !check.sizeNote &&
          `, kept under ${Math.round(preset.maxBytes! / (1024 * 1024))} MB`}
      </AlertTitle>
      {warnings.length > 0 && (
        <AlertDescription>
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
          {check.frameMismatch && (
            <Button onClick={onSwitchFrame} size="sm" variant="outline">
              Switch frame
            </Button>
          )}
        </AlertDescription>
      )}
    </Alert>
  );
}
