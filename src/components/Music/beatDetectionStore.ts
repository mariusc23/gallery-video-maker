import { create } from "zustand";

import type { AudioTrack } from "@/types";

import { analyzeBeats } from "@/audio/analyzeBeats";
import { applyToEveryVersion } from "@/store/history";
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
    const detected = {
      beats: result?.beats ?? [],
      bpm: result ? Math.round(result.bpm * 10) / 10 : undefined,
    };
    applyToEveryVersion((document) =>
      document.audioTracks.some((t) => t.id === track.id)
        ? {
            ...document,
            audioTracks: document.audioTracks.map((t) =>
              t.id === track.id ? { ...t, ...detected } : t
            ),
          }
        : document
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

export function songsWithoutBeats(
  tracks: readonly AudioTrack[],
  tried: ReadonlySet<string>
): AudioTrack[] {
  return tracks.filter(
    (track) => track.beats === undefined && !tried.has(track.id)
  );
}

// Runs one song at a time, because each run decodes the whole file into
// memory. A song is tried only once, so an undo that removes its beats or a
// failed run does not start it again. The user can still start it by hand.
export function watchForSongsWithoutBeats(): () => void {
  const tried = new Set<string>();
  let queue = Promise.resolve();
  const enqueue = (tracks: AudioTrack[]) => {
    for (const track of songsWithoutBeats(tracks, tried)) {
      tried.add(track.id);
      queue = queue.then(() => detectIfStillMissing(track.id));
    }
  };
  enqueue(useGalleryStore.getState().audioTracks);
  return useGalleryStore.subscribe((state, previous) => {
    if (state.audioTracks !== previous.audioTracks) enqueue(state.audioTracks);
  });
}

async function detectIfStillMissing(trackId: string): Promise<void> {
  const track = useGalleryStore
    .getState()
    .audioTracks.find((t) => t.id === trackId);
  if (track && track.beats === undefined) await detectTrackBeats(track);
}

function omit<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}

// The app imports this module at start, so every path that adds songs, such
// as a drop, the file picker or an opened project, gets beats.
const stopWatching = watchForSongsWithoutBeats();
import.meta.hot?.dispose(stopWatching);
