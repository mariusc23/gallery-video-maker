import { Button } from "@mariusc23/react/button";
import { Progress, ProgressLabel } from "@mariusc23/react/progress";
import { ScanSearch } from "lucide-react";

import { analyzePhotos, usePhotoAnalysis } from "@/store/photoAnalysis";
import { useGalleryStore } from "@/store/useGalleryStore";
import { needsAnalysis } from "@/utils/photoMetadata";

export function AnalyzePhotosNotice() {
  const photos = useGalleryStore((state) => state.photos);
  const progress = usePhotoAnalysis((state) => state.progress);
  const pendingCount = Object.values(photos).filter(needsAnalysis).length;

  if (progress) {
    return (
      <div className="bg-muted/50 rounded-lg border p-2.5">
        <Progress
          value={Math.round((progress.completed / progress.total) * 100)}
        >
          <ProgressLabel className="text-xs">
            Analyzing {progress.completed} of {progress.total} photos…
          </ProgressLabel>
        </Progress>
      </div>
    );
  }

  if (pendingCount === 0) return null;

  return (
    <div className="bg-muted/50 flex items-center gap-2.5 rounded-lg border p-2.5">
      <ScanSearch className="text-muted-foreground size-4 shrink-0" />
      <p className="flex-1 text-xs leading-snug">
        {pendingCount === 1 ? "1 photo has" : `${pendingCount} photos have`} no
        face, date or duplicate data yet.
      </p>
      <Button onClick={() => void analyzePhotos()} size="sm" variant="outline">
        Analyze
      </Button>
    </div>
  );
}
