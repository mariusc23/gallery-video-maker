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
      <div className="bg-muted/50 space-y-2 rounded-lg border p-3">
        <p className="text-sm">
          Analyzing {progress.completed} of {progress.total} photos…
        </p>
        <Progress
          value={Math.round((progress.completed / progress.total) * 100)}
        />
      </div>
    );
  }

  if (pendingCount === 0) return null;

  return (
    <div className="bg-muted/50 flex items-center gap-3 rounded-lg border p-3">
      <ScanSearch className="text-muted-foreground h-5 w-5 shrink-0" />
      <p className="flex-1 text-sm">
        {pendingCount === 1 ? "1 photo has" : `${pendingCount} photos have`} no
        face, date or duplicate data yet.
      </p>
      <Button onClick={() => void analyzePhotos()} size="sm" variant="outline">
        Analyze
      </Button>
    </div>
  );
}
