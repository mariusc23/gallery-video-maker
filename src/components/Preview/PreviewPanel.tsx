import { lazy, Suspense } from "react";

import { AspectRatioPicker } from "@/components/Project/AspectRatioPicker";
import { TrackView } from "@/components/Timeline/Track/TrackView";
import { useGalleryStore } from "@/store/useGalleryStore";

const PreviewPlayer = lazy(() =>
  import("./PreviewPlayer").then((module) => ({
    default: module.PreviewPlayer,
  }))
);

export function PreviewPanel() {
  const slides = useGalleryStore((state) => state.slides);
  const totalDuration = useGalleryStore((state) => state.getTotalDuration());

  return (
    <div className="flex h-full flex-col p-4">
      <div className="mb-4">
        <h2 className="text-sm font-semibold">Preview</h2>
        <p className="text-muted-foreground text-xs">
          {(totalDuration / 30).toFixed(1)} seconds total
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center overflow-hidden rounded-lg bg-black">
        {slides.length === 0 ? (
          <div className="text-muted-foreground flex flex-col items-center gap-3 text-center text-sm">
            <p>
              Preview will appear here
              <br />
              when you add slides
            </p>
            <div className="flex items-center gap-2">
              <span>Frame</span>
              <AspectRatioPicker />
            </div>
          </div>
        ) : (
          <Suspense>
            <PreviewPlayer durationInFrames={totalDuration || 90} />
          </Suspense>
        )}
      </div>

      <TrackView />
    </div>
  );
}
