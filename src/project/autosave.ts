import type { Photo, Slide } from "@/types";

import { replaceDocument } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

import type { SerializedPhoto } from "./types";

import { deleteValue, getValue, setValue } from "./db";
import { useDocumentStore } from "./documentStore";
import { serializePhoto } from "./serialize";

const SESSIONS_DIR = "sessions";
const SESSION_FILE = "session.json";
const PHOTOS_DIR = "photos";
const LOCK_PREFIX = "gallery-session:";
const SESSION_ID_KEY = "gallery-session-id";
const WRITE_DELAY_MS = 800;
const MAX_KEPT_SESSIONS = 5;

interface ClaimedSession {
  data: null | SessionFile;
  dir: FileSystemDirectoryHandle;
  id: string;
}

interface SessionFile {
  fileName: null | string;
  isDirty: boolean;
  photos: StoredPhoto[];
  savedAt: number;
  slides: Slide[];
  version: 1;
}

interface StoredPhoto extends SerializedPhoto {
  thumbnail: string;
}

let started = false;

export function isAutosaveSupported(): boolean {
  return (
    typeof navigator.storage?.getDirectory === "function" &&
    "locks" in navigator &&
    typeof FileSystemFileHandle !== "undefined" &&
    "createWritable" in FileSystemFileHandle.prototype
  );
}

// A window owns one session for as long as it holds the session's Web Lock.
// A session without a holder belongs to a closed window and can be restored.
export async function startAutosave({ fresh }: { fresh: boolean }) {
  if (started || !isAutosaveSupported()) return;
  started = true;

  const root = await navigator.storage.getDirectory();
  const sessionsDir = await root.getDirectoryHandle(SESSIONS_DIR, {
    create: true,
  });
  const session = await claimSession(sessionsDir, fresh);
  sessionStorage.setItem(SESSION_ID_KEY, session.id);

  if (session.data && session.data.photos.length > 0) {
    await restoreSession(session);
  }
  await pruneSessions(sessionsDir, session.id);
  await watchSession(session);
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
        .filter(({ data }) => data.photos.length > 0)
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

async function pruneSessions(
  sessionsDir: FileSystemDirectoryHandle,
  ownId: string
): Promise<void> {
  const held = await heldLockNames();
  const orphans = (await listSessions(sessionsDir))
    .filter(({ id }) => id !== ownId && !held.has(LOCK_PREFIX + id))
    .sort((a, b) => b.data.savedAt - a.data.savedAt);
  const kept = orphans
    .filter(({ data }) => data.photos.length > 0)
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
        aspectRatio: stored.aspectRatio,
        faceCenter: stored.faceCenter,
        file,
        height: stored.height,
        id: stored.id,
        kind: stored.kind ?? "image",
        thumbnail: stored.thumbnail,
        url: URL.createObjectURL(file),
        video: stored.video,
        width: stored.width,
      };
    } catch (error) {
      console.warn(`Autosaved photo ${stored.id} is missing`, error);
    }
  }

  const fileHandle =
    (await getValue<FileSystemFileHandle>(id).catch(() => undefined)) ?? null;
  replaceDocument({ photos, slides: data.slides });
  useDocumentStore.getState().markRestored({
    fileHandle,
    fileName: data.fileName,
    isDirty: data.isDirty,
  });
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

async function watchSession({ dir, id }: ClaimedSession): Promise<void> {
  const photosDir = await dir.getDirectoryHandle(PHOTOS_DIR, { create: true });
  const writtenPhotoIds = new Set<string>();
  for await (const name of photosDir.keys()) writtenPhotoIds.add(name);

  let version = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue = Promise.resolve();
  let savedHandle: FileSystemFileHandle | null | undefined;
  let persistenceRequested = false;

  const write = async (writtenVersion: number) => {
    const { photos, slides } = useGalleryStore.getState();
    const document = useDocumentStore.getState();

    for (const photo of Object.values(photos)) {
      if (writtenPhotoIds.has(photo.id)) continue;
      await writeFile(photosDir, photo.id, photo.file);
      writtenPhotoIds.add(photo.id);
    }
    for (const photoId of [...writtenPhotoIds]) {
      if (photos[photoId]) continue;
      await photosDir.removeEntry(photoId).catch(() => {});
      writtenPhotoIds.delete(photoId);
    }

    const session: SessionFile = {
      fileName: document.fileName,
      isDirty: document.isDirty,
      photos: Object.values(photos).map((photo) => ({
        ...serializePhoto(photo),
        thumbnail: photo.thumbnail,
      })),
      savedAt: Date.now(),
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
    if (!persistenceRequested && session.photos.length > 0) {
      persistenceRequested = true;
      void navigator.storage.persist?.();
    }
    if (writtenVersion === version) {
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
        .catch((error) => console.warn("Autosave failed", error));
    }, WRITE_DELAY_MS);
  };

  useGalleryStore.subscribe((state, previous) => {
    if (state.photos !== previous.photos || state.slides !== previous.slides) {
      schedule();
    }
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
  await writable.write(data);
  await writable.close();
}
