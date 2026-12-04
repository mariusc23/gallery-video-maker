import type { PlayerRef } from "@remotion/player";

import { Player } from "@remotion/player";
import { useEffect, useRef } from "react";

import { VideoComposition } from "@/remotion/VideoComposition";
import { useGalleryStore } from "@/store/useGalleryStore";

export function PreviewPlayer({
  durationInFrames,
}: {
  durationInFrames: number;
}) {
  const playheadFrame = useGalleryStore((state) => state.playheadFrame);
  const playerRef = useRef<PlayerRef>(null);

  useEffect(() => {
    playerRef.current?.seekTo(playheadFrame);
  }, [playheadFrame]);

  return (
    <Player
      component={VideoComposition}
      compositionHeight={1080}
      compositionWidth={1920}
      controls
      durationInFrames={durationInFrames}
      fps={30}
      ref={playerRef}
      style={{
        maxHeight: "100%",
        width: "100%",
      }}
    />
  );
}
