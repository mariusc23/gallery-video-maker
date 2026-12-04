import { create, type StoreApi } from "zustand";

import type { Photo, Slide } from "@/types";

import { normalizeSlides } from "@/utils/clipTiming";
import { revokePhotoUrls } from "@/utils/photoUtils";

import type { GalleryStore } from "./useGalleryStore";

export const HISTORY_LIMIT = 100;
export const MERGE_WINDOW_MS = 1000;

export interface GalleryDocument {
  photos: Record<string, Photo>;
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
    if (state.photos !== previous.photos || state.slides !== previous.slides) {
      console.error(
        "Photos or slides changed outside recordChange, so undo cannot revert it."
      );
    }
  });
}

export function endGesture(): void {
  if (!isGestureActive) return;
  isGestureActive = false;
  commit(undefined);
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

export function replaceDocument(document: GalleryDocument): void {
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
      currentSlideId: null,
      photos: document.photos,
      playheadFrame: 0,
      selectedSlideIds: new Set(),
      slides: normalizeSlides(document.slides, document.photos),
    });
  } finally {
    isApplying = false;
  }
  releasePhotos(dropped);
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
      currentSlideId,
      photos: document.photos,
      playheadFrame: Math.min(
        state.playheadFrame,
        Math.max(0, totalFrames - 1)
      ),
      selectedSlideIds,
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
    if (
      after.photos !== change.before.photos ||
      after.slides !== change.before.slides
    ) {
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

  releasePhotos(dropped);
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
  const { photos, slides } = galleryStore().getState();
  return { photos, slides };
}

function readSelection(): Selection {
  const { currentSlideId, selectedSlideIds } = galleryStore().getState();
  return { currentSlideId, selectedSlideIds };
}

function releasePhotos(dropped: GalleryDocument[]): void {
  const candidates = new Set<Photo>();
  for (const document of dropped) {
    for (const photo of Object.values(document.photos)) candidates.add(photo);
  }
  if (candidates.size === 0) return;

  const photoMaps = new Set<Record<string, Photo>>([
    galleryStore().getState().photos,
  ]);
  for (const document of [...documentsIn(past), ...documentsIn(future)]) {
    photoMaps.add(document.photos);
  }
  if (pending) photoMaps.add(pending.before.photos);

  const retained = new Set<Photo>();
  for (const photos of photoMaps) {
    for (const photo of Object.values(photos)) retained.add(photo);
  }
  revokePhotoUrls([...candidates].filter((photo) => !retained.has(photo)));
}
