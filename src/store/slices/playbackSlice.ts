import type { SliceCreator } from "./types";

export interface PlaybackSlice {
  fps: number;
  isPlaying: boolean;
  playheadFrame: number;
  setPlayheadFrame: (frame: number) => void;
  setPlaying: (playing: boolean) => void;
}

export const createPlaybackSlice: SliceCreator<PlaybackSlice> = (set) => ({
  fps: 30,
  isPlaying: false,
  playheadFrame: 0,
  setPlayheadFrame: (frame) => set({ playheadFrame: frame }),
  setPlaying: (playing) => set({ isPlaying: playing }),
});
