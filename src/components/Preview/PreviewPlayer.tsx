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
      className="overflow-hidden rounded-md bg-black shadow-2xl ring-1 ring-black/10 dark:ring-white/10"
      clickToPlay
      component={VideoComposition}
      compositionHeight={height}
      compositionWidth={width}
      controls={false}
      doubleClickToFullscreen
      durationInFrames={durationInFrames}
      fps={30}
      ref={playerRef}
      spaceKeyToPlayOrPause={false}
      style={{
        aspectRatio: `${width} / ${height}`,
        width: `min(100cqw, calc(100cqh * ${width / height}))`,
      }}
    />
  );
}
