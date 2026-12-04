import { Film } from "lucide-react";

import type { Photo } from "@/types";

import { BASE_FPS, formatClipTime } from "@/utils/clipTiming";

export function VideoBadge({ photo }: { photo: Photo }) {
  if (photo.kind !== "video") return null;
  return (
    <div className="absolute bottom-1 left-1 flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
      <Film className="h-3 w-3" />
      {formatClipTime(Math.round((photo.video?.duration ?? 0) * BASE_FPS))}
    </div>
  );
}
