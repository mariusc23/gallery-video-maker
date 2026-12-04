import type { PlayerRef } from "@remotion/player";

import { Player } from "@remotion/player";
import { useEffect, useRef } from "react";

import { resolutionFor } from "@/export/types";
import { VideoComposition } from "@/remotion/VideoComposition";
import { useGalleryStore } from "@/store/useGalleryStore";

import { usePlayerBridge } from "./playerBridge";

export function PreviewPlayer({
  durationInFrames,
}: {
  durationInFrames: number;
}) {
  const playheadFrame = useGalleryStore((state) => state.playheadFrame);
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const { height, width } = resolutionFor("1080p", aspectRatio);
  const playerRef = useRef<PlayerRef>(null);
  usePlayerBridge(playerRef);

  useEffect(() => {
    playerRef.current?.seekTo(playheadFrame);
  }, [playheadFrame]);

  return (
    <Player
      component={VideoComposition}
      compositionHeight={height}
      compositionWidth={width}
      controls
      durationInFrames={durationInFrames}
      fps={30}
      ref={playerRef}
      style={{
        aspectRatio: `${width} / ${height}`,
        maxHeight: "100%",
        maxWidth: "100%",
        ...(width >= height ? { width: "100%" } : { height: "100%" }),
      }}
    />
  );
}
