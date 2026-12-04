import { useCallback, useState } from "react";

import { useGalleryStore } from "@/store/useGalleryStore";
import { revokePhotoUrls } from "@/utils/photoUtils";

import { deserializeProject } from "./deserialize";
import { useDocumentStore } from "./documentStore";

export interface ProjectProgress {
  current: number;
  error?: string;
  percentage: number;
  status: ProjectStatus;
  total: number;
}

export type ProjectStatus = "deserializing" | "error" | "idle" | "success";

export function useProject() {
  const [progress, setProgress] = useState<null | ProjectProgress>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const loadProject = useCallback(
    async (file: File, handle: FileSystemFileHandle | null = null) => {
      setIsProcessing(true);
      setProgress({
        current: 0,
        percentage: 0,
        status: "deserializing",
        total: 0,
      });

      try {
        const { photos: newPhotos, slides: newSlides } =
          await deserializeProject(file, (p) => {
            setProgress({
              current: p.current,
              percentage: Math.round((p.current / p.total) * 100),
              status: "deserializing",
              total: p.total,
            });
          });

        revokePhotoUrls(Object.values(useGalleryStore.getState().photos));
        useGalleryStore.setState({
          currentSlideId: null,
          photos: newPhotos,
          playheadFrame: 0,
          selectedSlideIds: new Set(),
          slides: newSlides,
        });
        useDocumentStore.getState().markOpened(file.name, handle);

        setProgress({
          current: Object.keys(newPhotos).length,
          percentage: 100,
          status: "success",
          total: Object.keys(newPhotos).length,
        });
      } catch (error) {
        setProgress({
          current: 0,
          error: error instanceof Error ? error.message : "Load failed",
          percentage: 0,
          status: "error",
          total: 0,
        });
      } finally {
        setIsProcessing(false);
      }
    },
    []
  );

  const resetProgress = useCallback(() => {
    setProgress(null);
  }, []);

  return {
    isProcessing,
    loadProject,
    progress,
    resetProgress,
  };
}
