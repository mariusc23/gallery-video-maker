import { Spinner } from "@mariusc23/react/spinner";
import { cn } from "@mariusc23/recipes/utils";
import { Images, Music, Palette } from "lucide-react";

import { type SidePanel, togglePanel, useWorkspace } from "@/app/workspace";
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
      className="bg-sidebar flex w-16 shrink-0 flex-col items-center gap-1 border-r py-2"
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
        "group text-muted-foreground hover:text-foreground focus-visible:ring-ring/40 relative flex w-13 cursor-pointer flex-col items-center gap-1 rounded-md py-2 text-xs font-medium transition-colors outline-none focus-visible:ring-3",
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
          "group-hover:bg-sidebar-accent flex h-8 w-10 items-center justify-center rounded-md transition-colors",
          isActive && "bg-sidebar-accent"
        )}
      >
        {busy ? (
          <Spinner aria-hidden className="size-4.5" />
        ) : (
          <Icon className="size-4.5" />
        )}
      </span>
      {label}
      {badge !== undefined && badge > 0 && (
        <span className="bg-primary text-primary-foreground ring-sidebar absolute top-1 right-0.5 z-10 min-w-4 rounded-full px-1 text-[10px] leading-4 tabular-nums ring-2">
          {badge > 999 ? "999+" : badge}
        </span>
      )}
    </button>
  );
}
