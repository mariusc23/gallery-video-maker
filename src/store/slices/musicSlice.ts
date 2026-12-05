import type { AudioTrack } from "@/types";

import { createAudioTrack } from "@/audio/audioFiles";
import { trackTimelineEnd } from "@/audio/musicEnvelope";

import type { SliceCreator } from "./types";

import { recordChange } from "../history";

export type AudioTrackUpdate = Partial<Omit<AudioTrack, "file" | "id" | "url">>;

export interface MusicSlice {
  addAudioTracks: (
    files: File[]
  ) => Promise<{ failed: string[]; tracks: AudioTrack[] }>;
  audioTracks: AudioTrack[];
  removeAudioTrack: (trackId: string) => void;
  updateAudioTrack: (trackId: string, updates: AudioTrackUpdate) => void;
}

export const createMusicSlice: SliceCreator<MusicSlice> = (set, get) => ({
  addAudioTracks: async (files) => {
    let startTime = Math.max(0, ...get().audioTracks.map(trackTimelineEnd));
    const tracks: AudioTrack[] = [];
    const failed: string[] = [];
    for (const file of files) {
      try {
        const track = await createAudioTrack(file, startTime);
        tracks.push(track);
        startTime = trackTimelineEnd(track);
      } catch (error) {
        console.warn(`Could not add ${file.name}`, error);
        failed.push(file.name);
      }
    }
    if (tracks.length > 0) {
      recordChange(tracks.length === 1 ? "Add music" : "Add music tracks", () =>
        set((state) => ({ audioTracks: [...state.audioTracks, ...tracks] }))
      );
    }
    return { failed, tracks };
  },

  audioTracks: [],

  removeAudioTrack: (trackId) =>
    recordChange("Remove music", () =>
      set((state) => ({
        audioTracks: state.audioTracks.filter((track) => track.id !== trackId),
      }))
    ),

  updateAudioTrack: (trackId, updates) =>
    recordChange("Edit music", () =>
      set((state) => ({
        audioTracks: state.audioTracks.map((track) =>
          track.id === trackId ? { ...track, ...updates } : track
        ),
      }))
    ),
});
