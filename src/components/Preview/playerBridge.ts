import type { CallbackListener, PlayerRef } from "@remotion/player";

import { type RefObject, type SyntheticEvent, useEffect } from "react";
import { create } from "zustand";

import { useGalleryStore } from "@/store/useGalleryStore";

type FrameListener = (frame: number) => void;

let activePlayer: null | PlayerRef = null;
const frameListeners = new Set<FrameListener>();

export const usePlayerStatus = create<{ isMuted: boolean; isReady: boolean }>(
  () => ({ isMuted: false, isReady: false })
);

export function currentPlayerFrame(): number {
  return (
    activePlayer?.getCurrentFrame() ?? useGalleryStore.getState().playheadFrame
  );
}

export function enterFullscreen(): void {
  activePlayer?.requestFullscreen();
}

export function pausePlayer(): void {
  activePlayer?.pause();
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

export function toggleMuted(): void {
  if (!activePlayer) return;
  if (activePlayer.isMuted()) activePlayer.unmute();
  else activePlayer.mute();
}

export function togglePlayback(event?: SyntheticEvent): void {
  activePlayer?.toggle(event);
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
    const onMuteChange = () =>
      usePlayerStatus.setState({ isMuted: player.isMuted() });
    const onPlay = () => setPlaying(true);
    const onPause = () => {
      setPlaying(false);
      setPlayheadFrame(player.getCurrentFrame());
    };

    usePlayerStatus.setState({ isMuted: player.isMuted(), isReady: true });
    player.addEventListener("frameupdate", onFrame);
    player.addEventListener("mutechange", onMuteChange);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onPause);
    player.addEventListener("ended", onPause);
    return () => {
      player.removeEventListener("frameupdate", onFrame);
      player.removeEventListener("mutechange", onMuteChange);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onPause);
      player.removeEventListener("ended", onPause);
      if (activePlayer === player) {
        activePlayer = null;
        usePlayerStatus.setState({ isReady: false });
      }
      setPlaying(false);
    };
  }, [ref]);
}
