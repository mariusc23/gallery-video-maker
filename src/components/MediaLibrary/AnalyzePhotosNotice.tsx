import { ScanSearch } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { analyzePhotos, usePhotoAnalysis } from "@/store/photoAnalysis";
import { useGalleryStore } from "@/store/useGalleryStore";
import { needsAnalysis } from "@/utils/photoMetadata";

export function AnalyzePhotosNotice() {
  const photos = useGalleryStore((state) => state.photos);
  const progress = usePhotoAnalysis((state) => state.progress);
  const pendingCount = Object.values(photos).filter(needsAnalysis).length;

  if (progress) {
    return (
      <div className="bg-muted/50 space-y-2 rounded-md border p-2.5">
        <p className="text-xs">
          Analyzing {progress.completed} of {progress.total} photos…
        </p>
        <Progress
          className="h-1"
          value={Math.round((progress.completed / progress.total) * 100)}
        />
      </div>
    );
  }

  if (pendingCount === 0) return null;

  return (
    <div className="bg-muted/50 flex items-center gap-2.5 rounded-md border p-2.5">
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
