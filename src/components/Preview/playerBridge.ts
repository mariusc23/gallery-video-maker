import type { CallbackListener, PlayerRef } from "@remotion/player";

import { type RefObject, useEffect } from "react";

import { useGalleryStore } from "@/store/useGalleryStore";

type FrameListener = (frame: number) => void;

let activePlayer: null | PlayerRef = null;
const frameListeners = new Set<FrameListener>();

export function currentPlayerFrame(): number {
  return (
    activePlayer?.getCurrentFrame() ?? useGalleryStore.getState().playheadFrame
  );
}

// The store playheadFrame only changes when something seeks, so a seek to the
// same frame after playback would not move the player. Seeking the player as
// well makes every scrub take effect.
export function seekPlayer(frame: number): void {
  useGalleryStore.getState().setPlayheadFrame(frame);
  activePlayer?.seekTo(frame);
}

export function subscribePlayerFrame(listener: FrameListener): () => void {
  frameListeners.add(listener);
  return () => {
    frameListeners.delete(listener);
  };
}

export function usePlayerBridge(ref: RefObject<null | PlayerRef>): void {
  useEffect(() => {
    const player = ref.current;
    if (!player) return;
    activePlayer = player;
    const { setPlayheadFrame, setPlaying } = useGalleryStore.getState();

    const onFrame: CallbackListener<"frameupdate"> = ({ detail }) => {
      for (const listener of frameListeners) listener(detail.frame);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => {
      setPlaying(false);
      setPlayheadFrame(player.getCurrentFrame());
    };

    player.addEventListener("frameupdate", onFrame);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onPause);
    player.addEventListener("ended", onPause);
    return () => {
      player.removeEventListener("frameupdate", onFrame);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onPause);
      player.removeEventListener("ended", onPause);
      if (activePlayer === player) activePlayer = null;
      setPlaying(false);
    };
  }, [ref]);
}
