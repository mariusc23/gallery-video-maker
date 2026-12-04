import { create } from "zustand";

import { deleteValue, getValuesWithPrefix, setValue } from "./db";

const KEY_PREFIX = "recent:";
const MAX_RECENT_PROJECTS = 8;

export interface RecentProject {
  handle: FileSystemFileHandle;
  id: string;
  name: string;
  openedAt: number;
}

interface StoredRecentProject {
  handle: FileSystemFileHandle;
  name: string;
  openedAt: number;
}

export const useRecentProjects = create<{ entries: RecentProject[] }>(() => ({
  entries: [],
}));

let pendingChange: Promise<unknown> = Promise.resolve();

export function forgetRecentProject(id: string): Promise<void> {
  return runInOrder(async () => {
    await deleteValue(KEY_PREFIX + id);
    useRecentProjects.setState((state) => ({
      entries: state.entries.filter((entry) => entry.id !== id),
    }));
  });
}

export async function openRecentProject(
  entry: RecentProject
): Promise<{ file: File; handle: FileSystemFileHandle }> {
  const descriptor = { mode: "read" } as const;
  if ((await entry.handle.queryPermission(descriptor)) !== "granted") {
    const permission = await entry.handle.requestPermission(descriptor);
    if (permission !== "granted") {
      throw new Error(`Permission to open ${entry.name} was denied.`);
    }
  }

  try {
    return { file: await entry.handle.getFile(), handle: entry.handle };
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") {
      await forgetRecentProject(entry.id);
      throw new Error(`${entry.name} was moved or deleted.`, { cause: error });
    }
    throw error;
  }
}

export function refreshRecentProjects(): Promise<void> {
  return runInOrder(async () => {
    useRecentProjects.setState({ entries: await readEntries() });
  }).catch((error) => console.warn("Could not read recent projects", error));
}

export function rememberRecentProject(
  handle: FileSystemFileHandle
): Promise<void> {
  return runInOrder(() => addEntry(handle));
}

async function addEntry(handle: FileSystemFileHandle): Promise<void> {
  const entries = await readEntries();

  let existingId: null | string = null;
  for (const entry of entries) {
    if (await entry.handle.isSameEntry(handle)) {
      existingId = entry.id;
      break;
    }
  }

  const id = existingId ?? crypto.randomUUID();
  const stored: StoredRecentProject = {
    handle,
    name: handle.name,
    openedAt: Date.now(),
  };
  await setValue(KEY_PREFIX + id, stored);

  const updated = [
    { ...stored, id },
    ...entries.filter((entry) => entry.id !== id),
  ];
  for (const stale of updated.slice(MAX_RECENT_PROJECTS)) {
    await deleteValue(KEY_PREFIX + stale.id);
  }
  useRecentProjects.setState({
    entries: updated.slice(0, MAX_RECENT_PROJECTS),
  });
}

async function readEntries(): Promise<RecentProject[]> {
  const stored = await getValuesWithPrefix<StoredRecentProject>(KEY_PREFIX);
  return stored
    .map(({ key, value }) => ({ ...value, id: key.slice(KEY_PREFIX.length) }))
    .sort((a, b) => b.openedAt - a.openedAt);
}

function runInOrder<T>(change: () => Promise<T>): Promise<T> {
  const result = pendingChange.then(change);
  pendingChange = result.catch(() => {});
  return result;
}
