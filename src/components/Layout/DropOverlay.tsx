import { Upload } from "lucide-react";

import { cn } from "@/lib/utils";

export function DropOverlay({ visible }: { visible: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        "bg-background/60 pointer-events-none fixed inset-0 z-[60] flex items-center justify-center p-8 backdrop-blur-sm transition-opacity duration-150",
        visible ? "opacity-100" : "opacity-0"
      )}
    >
      <div className="border-primary bg-panel/90 flex h-full w-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed text-center">
        <span className="bg-primary text-primary-foreground flex size-14 items-center justify-center rounded-2xl shadow-lg">
          <Upload className="size-6" />
        </span>
        <p className="text-lg font-semibold">Drop to add to your project</p>
        <p className="text-muted-foreground text-sm">
          Photos and videos go to the media library, songs to Music
        </p>
      </div>
    </div>
  );
}
