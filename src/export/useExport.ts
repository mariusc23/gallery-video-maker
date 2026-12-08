import { useCallback, useRef, useState } from "react";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { useDocumentStore } from "@/project/documentStore";
import { downloadBlob } from "@/project/fileAccess";
import { useGalleryStore } from "@/store/useGalleryStore";

import type {
  ExportFormat,
  ExportFps,
  ExportOptions,
  ExportProgress,
  ExportResolution,
} from "./types";
import type { VideoContainer } from "./WebCodecsExporter";

import {
  notifyExportFinished,
  requestExportNotifications,
} from "./exportNotifications";
import { exportFileName } from "./exportSummary";
import { FcpxmlExporter } from "./fcpxml/FcpxmlExporter";
import { VideoExporter } from "./VideoExporter";
import { WorkerExporter } from "./WorkerExporter";

export interface ExportResult {
  fileName: string;
  size: number;
}

// What the dialog knew at the click. A null container means that WebCodecs
// cannot encode, and a null location means that the file downloads.
export interface VideoTarget {
  container: null | VideoContainer;
  location: null | Promise<FileSystemFileHandle | null>;
}

export function useExport() {
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const exporterRef = useRef<
    FcpxmlExporter | null | VideoExporter | WorkerExporter
  >(null);

  const slides = useGalleryStore((state) => state.slides);
  const photos = useGalleryStore((state) => state.photos);
  const audioTracks = useGalleryStore((state) => state.audioTracks);
  const settings = useGalleryStore((state) => state.settings);

  const startExport = useCallback(
    async (
      format: ExportFormat,
      resolution: ExportResolution,
      fps: ExportFps,
      extra: Pick<ExportOptions, "maxBitrate" | "omitFinalCutPulse"> = {},
      name = "",
      video?: VideoTarget
    ) => {
      if (slides.length === 0) {
        console.error("No slides to export");
        return;
      }

      if (format === "video") void requestExportNotifications();

      let destination: FileSystemFileHandle | undefined;
      if (video?.location) {
        const picked = await video.location.catch((error: unknown) => {
          console.warn("The save picker failed, so the video downloads", error);
          return undefined;
        });
        if (picked === null) return;
        destination = picked;
      }

      const reportProgress = (next: ExportProgress) => {
        setProgress(next);
        const isRunning =
          next.status === "rendering" || next.status === "encoding";
        useDocumentStore.setState({
          exportPercentage: isRunning ? next.percentage : null,
        });
      };

      setIsExporting(true);
      setResult(null);
      setProgress({
        currentFrame: 0,
        estimatedTimeRemaining: null,
        percentage: 0,
        status: "preparing",
        totalFrames: 0,
      });

      const options: ExportOptions = {
        aspectRatio: settings.aspectRatio,
        audioTracks,
        fps,
        ...extra,
        resolution,
        settings,
      };
      try {
        const exporter =
          format === "fcpxml"
            ? new FcpxmlExporter(options)
            : await videoExporter(options, video);
        exporterRef.current = exporter;

        const output =
          exporter instanceof WorkerExporter
            ? await exporter.export(
                slides,
                photos,
                COLLAGE_LAYOUTS,
                reportProgress,
                destination
              )
            : await exporter.export(
                slides,
                photos,
                COLLAGE_LAYOUTS,
                reportProgress
              );

        if (output instanceof Blob) {
          const extension =
            format === "fcpxml"
              ? "fcpxmld.zip"
              : output.type.includes("mp4")
                ? "mp4"
                : "webm";
          const fileName = exportFileName(name, extension);
          downloadBlob(output, fileName);
          setResult({ fileName, size: output.size });
        } else {
          setResult({ fileName: output.name, size: output.size });
        }
        notifyExportFinished({
          body:
            format === "fcpxml"
              ? "Your Final Cut Pro project is ready."
              : "Your video is ready.",
          succeeded: true,
        });
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        if (errorMessage !== "Export cancelled") {
          notifyExportFinished({ body: errorMessage, succeeded: false });
          setProgress({
            currentFrame: 0,
            error: (error as Error).message,
            estimatedTimeRemaining: null,
            percentage: 0,
            status: "error",
            totalFrames: 0,
          });
        }
      } finally {
        useDocumentStore.setState({ exportPercentage: null });
        setIsExporting(false);
        exporterRef.current = null;
      }
    },
    [audioTracks, slides, photos, settings]
  );

  const cancelExport = useCallback(() => {
    exporterRef.current?.cancel();
    setProgress({
      currentFrame: 0,
      estimatedTimeRemaining: null,
      percentage: 0,
      status: "cancelled",
      totalFrames: 0,
    });
    setIsExporting(false);
  }, []);

  const resetProgress = useCallback(() => {
    setProgress(null);
    setResult(null);
  }, []);

  return {
    cancelExport,
    canExport: slides.length > 0,
    isExporting,
    progress,
    resetProgress,
    result,
    startExport,
  };
}

async function videoExporter(
  options: ExportOptions,
  video: undefined | VideoTarget
): Promise<VideoExporter | WorkerExporter> {
  if (!video) {
    return (await WorkerExporter.create(options)) ?? new VideoExporter(options);
  }
  return video.container
    ? new WorkerExporter(options, video.container)
    : new VideoExporter(options);
}
