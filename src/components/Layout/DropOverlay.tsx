import { cn } from "@mariusc23/recipes/utils";
import { Upload } from "lucide-react";

export function DropOverlay({ visible }: { visible: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        "bg-background/60 pointer-events-none fixed inset-0 z-[60] flex items-center justify-center p-8 backdrop-blur-sm transition-opacity",
        visible ? "opacity-100" : "opacity-0"
      )}
    >
      <div className="border-ring bg-accent/90 flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed text-center">
        <span className="bg-background text-muted-foreground flex size-10 items-center justify-center rounded-full border">
          <Upload className="size-5" />
        </span>
        <p className="font-heading text-lg font-semibold">
          Drop to add to your project
        </p>
        <p className="text-muted-foreground text-sm">
          Photos and videos go to the media library, songs to Music
        </p>
      </div>
    </div>
  );
}
