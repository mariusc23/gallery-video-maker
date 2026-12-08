import { create, type StoreApi } from "zustand";

import type { AudioTrack, Photo, ProjectSettings, Slide } from "@/types";

import { normalizeClipSpeeds, normalizeSlides } from "@/utils/clipTiming";
import { revokePhotoUrls } from "@/utils/photoUtils";
import { resolveSettings } from "@/utils/projectSettings";

import type { GalleryStore } from "./useGalleryStore";

export const HISTORY_LIMIT = 100;
export const MERGE_WINDOW_MS = 1000;

export interface GalleryDocument {
  audioTracks: AudioTrack[];
  photos: Record<string, Photo>;
  settings: ProjectSettings;
  slides: Slide[];
}

export interface GalleryDocumentInput {
  audioTracks?: AudioTrack[];
  photos: Record<string, Photo>;
  settings?: Partial<ProjectSettings>;
  slides: Slide[];
}

interface HistoryEntry {
  after: GalleryDocument;
  before: GalleryDocument;
  label: string;
  selectionAfter: Selection;
  selectionBefore: Selection;
}

interface PendingChange {
  before: GalleryDocument;
  label: string;
  selectionBefore: Selection;
}

interface Selection {
  currentSlideId: null | string;
  selectedSlideIds: Set<string>;
}

export const useHistoryStore = create<{
  redoLabel: null | string;
  undoLabel: null | string;
}>(() => ({ redoLabel: null, undoLabel: null }));

let store: null | StoreApi<GalleryStore> = null;
let past: HistoryEntry[] = [];
let future: HistoryEntry[] = [];
let pending: null | PendingChange = null;
let isGestureActive = false;
let isApplying = false;
let mergeTarget: null | { entry: HistoryEntry; key: string; time: number } =
  null;

// Analysis results, such as the beats of a song, are facts about the media
// and not edits. They go into every version in the history, so that undo and
// redo keep them and they are not an undo step of their own. The update must
// return the same document when it changes nothing.
export function applyToEveryVersion(
  update: (document: GalleryDocument) => GalleryDocument
): void {
  for (const entry of [...past, ...future]) {
    entry.before = update(entry.before);
    entry.after = update(entry.after);
  }
  if (pending) pending.before = update(pending.before);
  const current = readDocument();
  const next = update(current);
  if (next === current) return;
  isApplying = true;
  try {
    galleryStore().setState(next);
  } finally {
    isApplying = false;
  }
}

export function beginPointerGesture(label: string): void {
  startGesture(label);
  const finish = () => {
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    window.removeEventListener("blur", finish);
    endGesture();
  };
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
  window.addEventListener("blur", finish);
}

export function connectHistory(galleryStore: StoreApi<GalleryStore>): void {
  store = galleryStore;
  if (!import.meta.env.DEV) return;
  galleryStore.subscribe((state, previous) => {
    if (pending || isApplying) return;
    if (documentChanged(state, previous)) {
      console.error(
        "The document changed outside recordChange, so undo cannot revert it."
      );
    }
  });
}

export function documentChanged(
  a: GalleryDocument,
  b: GalleryDocument
): boolean {
  return (
    a.audioTracks !== b.audioTracks ||
    a.photos !== b.photos ||
    a.settings !== b.settings ||
    a.slides !== b.slides
  );
}

export function endGesture(): void {
  if (!isGestureActive) return;
  isGestureActive = false;
  commit(undefined);
}

export function hasContent(
  document: Pick<GalleryDocument, "audioTracks" | "photos" | "slides">
): boolean {
  return (
    document.slides.length > 0 ||
    document.audioTracks.length > 0 ||
    Object.keys(document.photos).length > 0
  );
}

// An opaque token for the newest change in the history, for undoChange.
export function lastChange(): null | object {
  return past.at(-1) ?? null;
}

export function mediaInHistory(): {
  photoIds: Set<string>;
  trackIds: Set<string>;
} {
  const documents = [...documentsIn(past), ...documentsIn(future)];
  if (pending) documents.push(pending.before);
  return {
    photoIds: new Set(documents.flatMap((doc) => Object.keys(doc.photos))),
    trackIds: new Set(
      documents.flatMap((doc) => doc.audioTracks.map((track) => track.id))
    ),
  };
}

export function pickDocument(state: GalleryDocument): GalleryDocument {
  const { audioTracks, photos, settings, slides } = state;
  return { audioTracks, photos, settings, slides };
}

export function recordChange<T>(
  label: string,
  change: () => T,
  options: { mergeKey?: string } = {}
): T {
  if (pending) return change();
  begin(label);
  try {
    return change();
  } finally {
    commit(options.mergeKey);
  }
}

export function redo(): void {
  if (pending) return;
  const entry = future.pop();
  if (!entry) return;
  past.push(entry);
  mergeTarget = null;
  apply(entry.after, entry.selectionAfter);
  publish();
}

export function replaceDocument(input: GalleryDocumentInput): void {
  const document: GalleryDocument = {
    audioTracks: input.audioTracks ?? [],
    photos: input.photos,
    settings: resolveSettings(input.settings),
    slides: input.slides,
  };
  const dropped = [
    readDocument(),
    ...documentsIn(past),
    ...documentsIn(future),
  ];
  past = [];
  future = [];
  pending = null;
  isGestureActive = false;
  mergeTarget = null;
  isApplying = true;
  try {
    galleryStore().setState({
      audioTracks: document.audioTracks,
      currentSlideId: null,
      photos: document.photos,
      playheadFrame: 0,
      selectedSlideIds: new Set(),
      settings: document.settings,
      slides: normalizeSlides(
        normalizeClipSpeeds(document.slides),
        document.photos
      ),
    });
  } finally {
    isApplying = false;
  }
  releaseMedia(dropped);
  publish();
}

export function startGesture(label: string): void {
  if (isGestureActive) endGesture();
  if (pending) return;
  begin(label);
  isGestureActive = true;
}

export function undo(): void {
  if (pending) return;
  const entry = past.pop();
  if (!entry) return;
  future.push(entry);
  mergeTarget = null;
  apply(entry.before, entry.selectionBefore);
  publish();
}

export function undoChange(change: object): boolean {
  if (pending || past.at(-1) !== change) return false;
  undo();
  return true;
}

function apply(document: GalleryDocument, selection: Selection): void {
  const slideIds = new Set(document.slides.map((slide) => slide.id));
  const selectedSlideIds = new Set(
    [...selection.selectedSlideIds].filter((id) => slideIds.has(id))
  );
  const currentSlideId =
    selection.currentSlideId && slideIds.has(selection.currentSlideId)
      ? selection.currentSlideId
      : null;
  const totalFrames = document.slides.reduce(
    (sum, slide) => sum + slide.duration,
    0
  );

  isApplying = true;
  try {
    galleryStore().setState((state) => ({
      audioTracks: document.audioTracks,
      currentSlideId,
      photos: document.photos,
      playheadFrame: Math.min(
        state.playheadFrame,
        Math.max(0, totalFrames - 1)
      ),
      selectedSlideIds,
      settings: document.settings,
      slides: document.slides,
    }));
  } finally {
    isApplying = false;
  }
}

function begin(label: string): void {
  pending = {
    before: readDocument(),
    label,
    selectionBefore: readSelection(),
  };
}

function commit(mergeKey: string | undefined): void {
  const change = pending;
  pending = null;
  if (!change) return;

  const after = readDocument();
  if (isSameDocument(after, change.before)) {
    if (documentChanged(after, change.before)) {
      isApplying = true;
      try {
        galleryStore().setState(change.before);
      } finally {
        isApplying = false;
      }
    }
    return;
  }

  const now = Date.now();
  const selectionAfter = readSelection();
  const dropped = documentsIn(future);
  future = [];

  if (
    mergeKey !== undefined &&
    mergeTarget?.key === mergeKey &&
    now - mergeTarget.time < MERGE_WINDOW_MS
  ) {
    dropped.push(mergeTarget.entry.after);
    mergeTarget.entry.after = after;
    mergeTarget.entry.selectionAfter = selectionAfter;
    mergeTarget.time = now;
  } else {
    const entry: HistoryEntry = {
      after,
      before: change.before,
      label: change.label,
      selectionAfter,
      selectionBefore: change.selectionBefore,
    };
    past.push(entry);
    mergeTarget =
      mergeKey === undefined ? null : { entry, key: mergeKey, time: now };
  }

  while (past.length > HISTORY_LIMIT) {
    dropped.push(...documentsIn(past.splice(0, 1)));
  }

  releaseMedia(dropped);
  publish();
}

function documentsIn(entries: HistoryEntry[]): GalleryDocument[] {
  return entries.flatMap((entry) => [entry.before, entry.after]);
}

function galleryStore(): StoreApi<GalleryStore> {
  if (!store) throw new Error("History is not connected to the gallery store");
  return store;
}

function isSameDocument(a: GalleryDocument, b: GalleryDocument): boolean {
  if (a.settings !== b.settings) return false;
  if (a.audioTracks.length !== b.audioTracks.length) return false;
  if (a.audioTracks.some((track, index) => track !== b.audioTracks[index])) {
    return false;
  }
  if (a.slides.length !== b.slides.length) return false;
  if (a.slides.some((slide, index) => slide !== b.slides[index])) return false;
  const photoIds = Object.keys(a.photos);
  if (photoIds.length !== Object.keys(b.photos).length) return false;
  return photoIds.every((id) => a.photos[id] === b.photos[id]);
}

function publish(): void {
  useHistoryStore.setState({
    redoLabel: future.at(-1)?.label ?? null,
    undoLabel: past.at(-1)?.label ?? null,
  });
}

function readDocument(): GalleryDocument {
  return pickDocument(galleryStore().getState());
}

function readSelection(): Selection {
  const { currentSlideId, selectedSlideIds } = galleryStore().getState();
  return { currentSlideId, selectedSlideIds };
}

function releaseMedia(dropped: GalleryDocument[]): void {
  const documents = [
    pickDocument(galleryStore().getState()),
    ...documentsIn(past),
    ...documentsIn(future),
    ...(pending ? [pending.before] : []),
  ];

  const photoCandidates = new Set<Photo>();
  const trackCandidates = new Set<AudioTrack>();
  for (const document of dropped) {
    for (const photo of Object.values(document.photos)) {
      photoCandidates.add(photo);
    }
    for (const track of document.audioTracks) trackCandidates.add(track);
  }

  if (photoCandidates.size > 0) {
    const retainedUrls = new Set<string>();
    for (const document of documents) {
      for (const photo of Object.values(document.photos)) {
        retainedUrls.add(photo.url);
      }
    }
    revokePhotoUrls(
      [...photoCandidates].filter((photo) => !retainedUrls.has(photo.url))
    );
  }

  if (trackCandidates.size > 0) {
    const retainedUrls = new Set(
      documents.flatMap((document) =>
        document.audioTracks.map((track) => track.url)
      )
    );
    for (const track of trackCandidates) {
      if (!retainedUrls.has(track.url)) URL.revokeObjectURL(track.url);
    }
  }
}
