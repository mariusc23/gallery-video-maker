import type { DraftChoices } from "@/utils/draft";

import { withUndoToast } from "@/app/notify";
import { analyzePhotos, usePhotoAnalysis } from "@/store/photoAnalysis";
import { useGalleryStore } from "@/store/useGalleryStore";
import { loadPlaceLookup, type PlaceLookup } from "@/utils/places";

import {
  detectTrackBeats,
  useBeatDetectionStore,
} from "../Music/beatDetectionStore";

export type MakeVideoStep = "analyzing" | "arranging" | "beats" | "places";

export async function makeVideo(
  choices: DraftChoices,
  onStep: (step: MakeVideoStep) => void
): Promise<void> {
  onStep("analyzing");
  await analyzePhotos();
  await until(usePhotoAnalysis, (state) => state.progress === null);

  const tracks = useGalleryStore
    .getState()
    .audioTracks.filter((track) => track.beats === undefined);
  if (tracks.length > 0) {
    onStep("beats");
    await Promise.all(tracks.map(detectTrackBeats));
    await until(
      useBeatDetectionStore,
      (state) => Object.keys(state.running).length === 0
    );
  }

  let placeAt: PlaceLookup | undefined;
  const photos = Object.values(useGalleryStore.getState().photos);
  if (
    choices.titles === "dayAndPlace" &&
    photos.some((photo) => photo.location)
  ) {
    onStep("places");
    placeAt = await loadPlaceLookup().catch((error: unknown) => {
      console.warn("Could not load place names", error);
      return undefined;
    });
  }

  onStep("arranging");
  withUndoToast(
    () => useGalleryStore.getState().makeDraft(choices, placeAt),
    () => `Made a video with ${slideCountText()}`
  );
}

function slideCountText(): string {
  const count = useGalleryStore.getState().slides.length;
  return count === 1 ? "1 slide" : `${count} slides`;
}

// Another part of the app can already be running the same work, in which
// case the call above returns at once and this waits for that run to end.
function until<State>(
  store: {
    getState: () => State;
    subscribe: (listener: (state: State) => void) => () => void;
  },
  isDone: (state: State) => boolean
): Promise<void> {
  if (isDone(store.getState())) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = store.subscribe((state) => {
      if (!isDone(state)) return;
      unsubscribe();
      resolve();
    });
  });
}
