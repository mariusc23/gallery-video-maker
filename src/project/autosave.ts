import type { AudioTrack, Photo, ProjectSettings, Slide } from "@/types";

import { showToast } from "@/app/toasts";
import {
  documentChanged,
  mediaInHistory,
  replaceDocument,
} from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { createImageUrl } from "@/utils/heifImage";

import type { SerializedAudioTrack, SerializedPhoto } from "./types";

import { deleteValue, getValue, setValue } from "./db";
import {
  type KeepMedia,
  restoreAudioTrack,
  restorePhotoMetadata,
} from "./deserialize";
import { useDocumentStore } from "./documentStore";
import { saveProject } from "./saveProject";
import { serializeAudioTrack, serializePhoto } from "./serialize";
import { hasRoomFor, isQuotaExceeded } from "./storageSpace";

const SESSIONS_DIR = "sessions";
const SESSION_FILE = "session.json";
const AUDIO_DIR = "audio";
const PHOTOS_DIR = "photos";
const LOCK_PREFIX = "gallery-session:";
const SESSION_ID_KEY = "gallery-session-id";
const WRITE_DELAY_MS = 800;
const MAX_KEPT_SESSIONS = 5;
const MEDIA_GRACE_MS = 60 * 60 * 1000;

export interface SessionMedia {
  adopt(): void;
  discard(): Promise<void>;
  keep: KeepMedia;
}

interface ClaimedSession {
  data: null | SessionFile;
  dir: FileSystemDirectoryHandle;
  id: string;
}

// An opened project claims the ids of the media that it puts in the session.
// Autosave does not write or remove a claimed file, because the open reads it.
interface MediaDirectories {
  audioDir: FileSystemDirectoryHandle;
  claimedAudioIds: Set<string>;
  claimedPhotoIds: Set<string>;
  photosDir: FileSystemDirectoryHandle;
  writtenAudioIds: Set<string>;
  writtenPhotoIds: Set<string>;
}

interface SessionFile {
  audioTracks?: SerializedAudioTrack[];
  fileName: null | string;
  isDirty: boolean;
  photos: StoredPhoto[];
  savedAt: number;
  settings?: Partial<ProjectSettings>;
  slides: Slide[];
  version: 1;
}

interface StoredPhoto extends SerializedPhoto {
  thumbnail: string;
}

let started = false;
let mediaWarningShown = false;
let sessionMedia: MediaDirectories | null = null;
let markAutosaveReady = () => {};
const autosaveReady = new Promise<void>((resolve) => {
  markAutosaveReady = resolve;
});

export function isAutosaveSupported(): boolean {
  return (
    typeof navigator.storage?.getDirectory === "function" &&
    "locks" in navigator &&
    typeof FileSystemFileHandle !== "undefined" &&
    "createWritable" in FileSystemFileHandle.prototype
  );
}

// The media of an opened project goes straight into the session, so that it
// is on disk once and does not depend on the project file, which a save to the
// same file replaces. Autosave takes the media over at adopt, which must run
// in the same task as the change to the document. Null means that autosave
// does not run. When the storage is full, keep rejects with a quota error for
// media that is not in the session yet.
export async function openSessionMedia(): Promise<null | SessionMedia> {
  if (!isAutosaveSupported()) return null;
  await autosaveReady;
  const session = sessionMedia;
  if (!session) return null;
  const directories = {
    audio: {
      claimed: session.claimedAudioIds,
      dir: session.audioDir,
      written: session.writtenAudioIds,
    },
    photo: {
      claimed: session.claimedPhotoIds,
      dir: session.photosDir,
      written: session.writtenPhotoIds,
    },
  };
  const claimed = { audio: new Set<string>(), photo: new Set<string>() };
  const added = { audio: new Set<string>(), photo: new Set<string>() };
  let isFull = false;
  return {
    adopt: () => {
      for (const kind of ["audio", "photo"] as const) {
        for (const id of claimed[kind]) {
          directories[kind].written.add(id);
          directories[kind].claimed.delete(id);
        }
      }
    },
    discard: async () => {
      for (const kind of ["audio", "photo"] as const) {
        const { claimed: sessionClaims, dir, written } = directories[kind];
        for (const id of claimed[kind]) sessionClaims.delete(id);
        for (const id of added[kind]) {
          if (!written.has(id)) await dir.removeEntry(id).catch(() => {});
        }
      }
    },
    keep: async ({ id, kind }, data, name, type) => {
      const { claimed: sessionClaims, dir, written } = directories[kind];
      sessionClaims.add(id);
      claimed[kind].add(id);
      try {
        if (!written.has(id) && !added[kind].has(id)) {
          if (isFull) throw new DOMException("No room", "QuotaExceededError");
          await writeMediaFile(dir, id, data);
          added[kind].add(id);
        }
        const stored = await (await dir.getFileHandle(id)).getFile();
        return new File([stored], name, {
          lastModified: stored.lastModified,
          type,
        });
      } catch (error) {
        sessionClaims.delete(id);
        claimed[kind].delete(id);
        if (isQuotaExceeded(error)) {
          isFull = true;
          warnMediaNotKept();
        }
        throw error;
      }
    },
  };
}

// A window owns one session for as long as it holds the session's Web Lock.
// A session without a holder belongs to a closed window and can be restored.
export async function startAutosave({ fresh }: { fresh: boolean }) {
  if (started || !isAutosaveSupported()) return;
  started = true;
  try {
    await runAutosave(fresh);
  } finally {
    markAutosaveReady();
  }
}

async function canStoreMedia(bytes: number): Promise<boolean> {
  if (bytes === 0) return true;
  const estimate = await navigator.storage.estimate?.().catch(() => undefined);
  if (hasRoomFor(estimate, bytes)) return true;
  warnMediaNotKept();
  return false;
}

async function claimSession(
  sessionsDir: FileSystemDirectoryHandle,
  fresh: boolean
): Promise<ClaimedSession> {
  const held = await heldLockNames();
  const candidates: string[] = [];
  const ownId = sessionStorage.getItem(SESSION_ID_KEY);
  if (ownId) candidates.push(ownId);
  if (!fresh) {
    const sessions = await listSessions(sessionsDir);
    candidates.push(
      ...sessions
        .filter(({ data }) => hasSessionContent(data))
        .sort((a, b) => b.data.savedAt - a.data.savedAt)
        .map(({ id }) => id)
    );
  }

  for (const id of candidates) {
    if (held.has(LOCK_PREFIX + id)) continue;
    if (!(await tryHoldLock(id))) continue;
    const dir = await sessionsDir.getDirectoryHandle(id, { create: true });
    return { data: await readSessionFile(dir), dir, id };
  }

  const id = crypto.randomUUID();
  await tryHoldLock(id);
  const dir = await sessionsDir.getDirectoryHandle(id, { create: true });
  return { data: null, dir, id };
}

function emptySession(): SessionFile {
  return {
    fileName: null,
    isDirty: false,
    photos: [],
    savedAt: 0,
    slides: [],
    version: 1,
  };
}

function hasSessionContent(data: SessionFile): boolean {
  return (
    data.photos.length > 0 ||
    data.slides.length > 0 ||
    (data.audioTracks?.length ?? 0) > 0
  );
}

async function heldLockNames(): Promise<Set<string>> {
  const { held = [] } = await navigator.locks.query();
  return new Set(held.map((lock) => lock.name ?? ""));
}

async function listSessions(sessionsDir: FileSystemDirectoryHandle) {
  const sessions: { data: SessionFile; id: string }[] = [];
  for await (const [id, entry] of sessionsDir.entries()) {
    if (entry.kind !== "directory") continue;
    const data = await readSessionFile(entry as FileSystemDirectoryHandle);
    sessions.push({
      data: data ?? emptySession(),
      id,
    });
  }
  return sessions;
}

// A download of a saved project reads the media files after the save
// returns, so a file stays for MEDIA_GRACE_MS after it leaves the document.
async function pruneMedia(
  dir: FileSystemDirectoryHandle,
  written: Set<string>,
  leftAt: Map<string, number>,
  isUsed: (id: string) => boolean
): Promise<void> {
  const now = Date.now();
  for (const id of [...written]) {
    if (isUsed(id)) {
      leftAt.delete(id);
      continue;
    }
    const left = leftAt.get(id) ?? now;
    leftAt.set(id, left);
    if (now - left < MEDIA_GRACE_MS) continue;
    await dir.removeEntry(id).catch(() => {});
    written.delete(id);
    leftAt.delete(id);
  }
}

async function pruneSessions(
  sessionsDir: FileSystemDirectoryHandle,
  ownId: string
): Promise<void> {
  const held = await heldLockNames();
  const orphans = (await listSessions(sessionsDir))
    .filter(({ id }) => id !== ownId && !held.has(LOCK_PREFIX + id))
    .sort((a, b) => b.data.savedAt - a.data.savedAt);
  const kept = orphans
    .filter(({ data }) => hasSessionContent(data))
    .slice(0, MAX_KEPT_SESSIONS);
  for (const { id } of orphans) {
    if (kept.some((session) => session.id === id)) continue;
    await sessionsDir.removeEntry(id, { recursive: true }).catch(() => {});
    await deleteValue(id).catch(() => {});
  }
}

async function readSessionFile(
  dir: FileSystemDirectoryHandle
): Promise<null | SessionFile> {
  try {
    const file = await (await dir.getFileHandle(SESSION_FILE)).getFile();
    const data = JSON.parse(await file.text()) as SessionFile;
    return data.version === 1 ? data : null;
  } catch {
    return null;
  }
}

async function restoreSession({ data, dir, id }: ClaimedSession) {
  if (!data) return;
  const photosDir = await dir.getDirectoryHandle(PHOTOS_DIR, { create: true });
  const photos: Record<string, Photo> = {};
  for (const stored of data.photos) {
    try {
      const blob = await (await photosDir.getFileHandle(stored.id)).getFile();
      const file = new File([blob], stored.fileName, {
        lastModified: blob.lastModified,
        type: stored.mimeType,
      });
      photos[stored.id] = {
        ...restorePhotoMetadata(stored),
        file,
        thumbnail: stored.thumbnail,
        url: await createImageUrl(file),
      };
    } catch (error) {
      console.warn(`Autosaved photo ${stored.id} is missing`, error);
    }
  }

  const audioDir = await dir.getDirectoryHandle(AUDIO_DIR, { create: true });
  const audioTracks: AudioTrack[] = [];
  for (const stored of data.audioTracks ?? []) {
    try {
      const blob = await (await audioDir.getFileHandle(stored.id)).getFile();
      const file = new File([blob], stored.fileName, { type: stored.mimeType });
      audioTracks.push(restoreAudioTrack(stored, file));
    } catch (error) {
      console.warn(`Autosaved audio ${stored.id} is missing`, error);
    }
  }

  const fileHandle =
    (await getValue<FileSystemFileHandle>(id).catch(() => undefined)) ?? null;
  replaceDocument({
    audioTracks,
    photos,
    settings: data.settings,
    slides: data.slides,
  });
  useDocumentStore.getState().markRestored({
    fileHandle,
    fileName: data.fileName,
    isDirty: data.isDirty,
  });
}

async function runAutosave(fresh: boolean) {
  const root = await navigator.storage.getDirectory();
  const sessionsDir = await root.getDirectoryHandle(SESSIONS_DIR, {
    create: true,
  });
  const session = await claimSession(sessionsDir, fresh);
  sessionStorage.setItem(SESSION_ID_KEY, session.id);

  if (session.data && hasSessionContent(session.data)) {
    await restoreSession(session);
  }
  await pruneSessions(sessionsDir, session.id);
  await watchSession(session);
}

function tryHoldLock(id: string): Promise<boolean> {
  return new Promise((resolve) => {
    void navigator.locks.request(
      LOCK_PREFIX + id,
      { ifAvailable: true },
      (lock) => {
        resolve(lock !== null);
        return lock ? new Promise<void>(() => {}) : undefined;
      }
    );
  });
}

function warnMediaNotKept() {
  if (mediaWarningShown) return;
  mediaWarningShown = true;
  showToast(
    "This browser is out of storage space, so autosave can't keep your media. Save the project to a file to keep your work.",
    { label: "Save", onClick: () => void saveProject({ saveAs: false }) }
  );
}

async function watchSession({ dir, id }: ClaimedSession): Promise<void> {
  const photosDir = await dir.getDirectoryHandle(PHOTOS_DIR, { create: true });
  const writtenPhotoIds = new Set<string>();
  for await (const name of photosDir.keys()) writtenPhotoIds.add(name);
  const audioDir = await dir.getDirectoryHandle(AUDIO_DIR, { create: true });
  const writtenAudioIds = new Set<string>();
  for await (const name of audioDir.keys()) writtenAudioIds.add(name);
  const claimedPhotoIds = new Set<string>();
  const claimedAudioIds = new Set<string>();
  sessionMedia = {
    audioDir,
    claimedAudioIds,
    claimedPhotoIds,
    photosDir,
    writtenAudioIds,
    writtenPhotoIds,
  };
  const leftAt = new Map<string, number>();

  let version = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue = Promise.resolve();
  let savedHandle: FileSystemFileHandle | null | undefined;
  let persistenceRequested = false;

  const write = async (writtenVersion: number) => {
    const { audioTracks, photos, settings, slides } =
      useGalleryStore.getState();
    const document = useDocumentStore.getState();

    const inHistory = mediaInHistory();
    await pruneMedia(photosDir, writtenPhotoIds, leftAt, (id) =>
      Boolean(
        photos[id] || inHistory.photoIds.has(id) || claimedPhotoIds.has(id)
      )
    );
    await pruneMedia(
      audioDir,
      writtenAudioIds,
      leftAt,
      (id) =>
        audioTracks.some((track) => track.id === id) ||
        inHistory.trackIds.has(id) ||
        claimedAudioIds.has(id)
    );

    const newPhotos = Object.values(photos).filter(
      (photo) =>
        !writtenPhotoIds.has(photo.id) && !claimedPhotoIds.has(photo.id)
    );
    const newTracks = audioTracks.filter(
      (track) =>
        !writtenAudioIds.has(track.id) && !claimedAudioIds.has(track.id)
    );
    const newBytes = [...newPhotos, ...newTracks].reduce(
      (total, media) => total + media.file.size,
      0
    );
    let isMediaKept = await canStoreMedia(newBytes);
    if (isMediaKept) {
      try {
        for (const photo of newPhotos) {
          await writeMediaFile(photosDir, photo.id, photo.file);
          writtenPhotoIds.add(photo.id);
        }
        for (const track of newTracks) {
          await writeMediaFile(audioDir, track.id, track.file);
          writtenAudioIds.add(track.id);
        }
      } catch (error) {
        if (!isQuotaExceeded(error)) throw error;
        isMediaKept = false;
        warnMediaNotKept();
      }
    }

    const session: SessionFile = {
      audioTracks: audioTracks.map(serializeAudioTrack),
      fileName: document.fileName,
      isDirty: document.isDirty,
      photos: Object.values(photos).map((photo) => ({
        ...serializePhoto(photo),
        thumbnail: photo.thumbnail,
      })),
      savedAt: Date.now(),
      settings,
      slides,
      version: 1,
    };
    await writeFile(dir, SESSION_FILE, JSON.stringify(session));

    if (document.fileHandle !== savedHandle) {
      if (document.fileHandle) {
        await setValue(id, document.fileHandle);
      } else {
        await deleteValue(id);
      }
      savedHandle = document.fileHandle;
    }
    if (!persistenceRequested && hasSessionContent(session)) {
      persistenceRequested = true;
      navigator.storage.persist?.().catch(() => {});
    }
    if (isMediaKept && writtenVersion === version) {
      useDocumentStore.setState({ isAutosaveCurrent: true });
    }
  };

  const schedule = () => {
    version++;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const scheduledVersion = version;
      queue = queue
        .then(() => write(scheduledVersion))
        .catch((error) => {
          if (isQuotaExceeded(error)) warnMediaNotKept();
          console.warn("Autosave failed", error);
        });
    }, WRITE_DELAY_MS);
  };

  useGalleryStore.subscribe((state, previous) => {
    if (documentChanged(state, previous)) schedule();
  });
  useDocumentStore.subscribe((state, previous) => {
    if (
      state.fileHandle !== previous.fileHandle ||
      state.fileName !== previous.fileName ||
      state.isDirty !== previous.isDirty
    ) {
      schedule();
    }
  });
  schedule();
}

async function writeFile(
  dir: FileSystemDirectoryHandle,
  name: string,
  data: Blob | string
): Promise<void> {
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(data);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => {});
    throw error;
  }
}

// If the write fails, an empty file stays. Restore and the next autosave
// then use that empty file as the media, so remove it.
async function writeMediaFile(
  dir: FileSystemDirectoryHandle,
  name: string,
  data: Blob
): Promise<void> {
  try {
    await writeFile(dir, name, data);
  } catch (error) {
    await dir.removeEntry(name).catch(() => {});
    throw error;
  }
}
