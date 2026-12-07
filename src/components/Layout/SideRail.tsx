import { Images, LoaderCircle, Music, Palette } from "lucide-react";

import { type SidePanel, togglePanel, useWorkspace } from "@/app/workspace";
import { cn } from "@/lib/utils";
import { useGalleryStore } from "@/store/useGalleryStore";

export function SideRail() {
  const panel = useWorkspace((state) => state.panel);
  const isAddingMusic = useWorkspace((state) => state.isAddingMusic);
  const mediaCount = useGalleryStore(
    (state) => Object.keys(state.photos).length
  );
  const musicCount = useGalleryStore((state) => state.audioTracks.length);
  const isUploading = useGalleryStore((state) => state.uploadProgress !== null);

  return (
    <nav
      aria-label="Panels"
      className="bg-background flex w-16 shrink-0 flex-col items-center gap-1 border-r py-2"
    >
      <RailButton
        badge={mediaCount}
        busy={isUploading}
        icon={Images}
        isActive={panel === "media"}
        label="Media"
        value="media"
      />
      <RailButton
        badge={musicCount}
        busy={isAddingMusic}
        icon={Music}
        isActive={panel === "music"}
        label="Music"
        value="music"
      />
      <RailButton
        icon={Palette}
        isActive={panel === "style"}
        label="Style"
        value="style"
      />
    </nav>
  );
}

function RailButton({
  badge,
  busy,
  icon: Icon,
  isActive,
  label,
  value,
}: {
  badge?: number;
  busy?: boolean;
  icon: typeof Images;
  isActive: boolean;
  label: string;
  value: SidePanel;
}) {
  return (
    <button
      aria-pressed={isActive}
      className={cn(
        "group text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 relative flex w-13 flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-medium transition-colors outline-none focus-visible:ring-2",
        isActive && "text-foreground"
      )}
      onClick={() => togglePanel(value)}
      title={
        isActive ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`
      }
      type="button"
    >
      <span
        className={cn(
          "group-hover:bg-accent flex h-8 w-10 items-center justify-center rounded-lg transition-colors",
          isActive && "bg-primary/12 text-primary group-hover:bg-primary/18"
        )}
      >
        {busy ? (
          <LoaderCircle className="size-4.5 animate-spin" />
        ) : (
          <Icon className="size-4.5" />
        )}
      </span>
      {label}
      {badge !== undefined && badge > 0 && (
        <span className="bg-muted text-foreground ring-background absolute top-1 right-0.5 z-10 min-w-4 rounded-full px-1 text-[9px] leading-4 tabular-nums ring-2">
          {badge > 999 ? "999+" : badge}
        </span>
      )}
    </button>
  );
}
