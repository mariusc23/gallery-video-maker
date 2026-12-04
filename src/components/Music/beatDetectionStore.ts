import { create } from "zustand";

import type { AudioTrack } from "@/types";

import { analyzeBeats } from "@/audio/analyzeBeats";
import { recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

interface BeatDetectionState {
  errors: Record<string, string>;
  running: Record<string, true>;
}

export const useBeatDetectionStore = create<BeatDetectionState>(() => ({
  errors: {},
  running: {},
}));

export async function detectTrackBeats(track: AudioTrack): Promise<void> {
  const { running } = useBeatDetectionStore.getState();
  if (running[track.id]) return;
  useBeatDetectionStore.setState((state) => ({
    errors: omit(state.errors, track.id),
    running: { ...state.running, [track.id]: true },
  }));

  try {
    const result = await analyzeBeats(track.file);
    const gallery = useGalleryStore.getState();
    if (!gallery.audioTracks.some((t) => t.id === track.id)) return;
    recordChange("Detect beats", () =>
      gallery.updateAudioTrack(track.id, {
        beats: result?.beats ?? [],
        bpm: result ? Math.round(result.bpm * 10) / 10 : undefined,
      })
    );
  } catch (error) {
    console.warn(`Beat detection failed for ${track.name}`, error);
    useBeatDetectionStore.setState((state) => ({
      errors: {
        ...state.errors,
        [track.id]: error instanceof Error ? error.message : String(error),
      },
    }));
  } finally {
    useBeatDetectionStore.setState((state) => ({
      running: omit(state.running, track.id),
    }));
  }
}

function omit<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}
