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
  const setPlaying = useGalleryStore((state) => state.setPlaying);
  const playerRef = useRef<PlayerRef>(null);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    const onPlay = () => setPlaying(true);
    const onStop = () => setPlaying(false);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onStop);
    player.addEventListener("ended", onStop);
    return () => {
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onStop);
      player.removeEventListener("ended", onStop);
    };
  }, [setPlaying]);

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
