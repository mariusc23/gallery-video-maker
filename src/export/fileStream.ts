import type { StreamTargetChunk } from "mediabunny";

export interface FileStream {
  discard(): void;
  stream: WritableStream<StreamTargetChunk>;
}

export interface SavedFile {
  name: string;
  size: number;
}

export interface ScratchFile extends FileStream {
  file(): Promise<File>;
}

type SyncAccessFileHandle = FileSystemFileHandle & {
  createSyncAccessHandle(): Promise<SyncAccessHandle>;
};

interface SyncAccessHandle {
  close(): void;
  flush(): void;
  write(buffer: Uint8Array, options: { at: number }): number;
}

// A cancelled output closes its stream, and a close keeps the partial file.
// The export keeps the file writer, so that it can abort the writer and the
// browser discards what was written.
export async function openFileStream(
  handle: FileSystemFileHandle
): Promise<FileStream> {
  const writer = (await handle.createWritable()).getWriter();
  let discarded = false;
  const discard = () => {
    if (discarded) return;
    discarded = true;
    writer.abort().catch(() => {});
  };
  return {
    discard,
    stream: new WritableStream<StreamTargetChunk>({
      abort: discard,
      close: () => (discarded ? undefined : writer.close()),
      write: (chunk) => writer.write(chunk),
    }),
  };
}

const VIDEO_DIR = "exports";
const MEDIA_DIR = "final-cut-media";
const LOCK_PREFIX = "gallery-export:";
const SCRATCH_MAX_AGE_MS = 60 * 60 * 1000;

export interface ScratchStore {
  discard(): Promise<void>;
  put(blob: Blob): Promise<Blob>;
  release(): void;
}

interface ExportDirectory {
  dir: FileSystemDirectoryHandle;
  release(): void;
  remove(): Promise<void>;
}

// Without a save picker, the video goes to the origin private file system and
// not to memory, because a long video is larger than the memory that Safari
// gives a page. Null means that this context cannot write to that file system
// synchronously, which is only possible in a worker, or that the write failed
// to start. The video then stays in memory.
export async function openScratchFile(): Promise<null | ScratchFile> {
  const opened = await openExportDirectory(VIDEO_DIR).catch(() => null);
  if (!opened) return null;
  try {
    const handle = await opened.dir.getFileHandle("video", { create: true });
    if (!("createSyncAccessHandle" in handle))
      throw new Error("No sync access");
    const access = await (
      handle as SyncAccessFileHandle
    ).createSyncAccessHandle();
    let open = true;
    const close = () => {
      if (!open) return;
      open = false;
      access.close();
      opened.release();
    };
    const discard = () => {
      close();
      void opened.remove();
    };
    return {
      discard,
      file: () => handle.getFile(),
      stream: new WritableStream<StreamTargetChunk>({
        abort: discard,
        close: () => {
          access.flush();
          close();
        },
        write: (chunk) => {
          access.write(chunk.data, { at: chunk.position });
        },
      }),
    };
  } catch {
    opened.release();
    await opened.remove();
    return null;
  }
}

// The media that a Final Cut bundle makes, such as crops, is about as large as
// the library, so it goes to the origin private file system and not to memory.
// Safari can write files there from the page from version 26. Before that, in
// other browsers without createWritable, and when a write fails, for example
// because the storage is full, the media stays in memory.
export async function openScratchStore(): Promise<ScratchStore> {
  const inMemory: ScratchStore = {
    discard: async () => {},
    put: async (blob) => blob,
    release: () => {},
  };
  const canWrite =
    typeof FileSystemFileHandle !== "undefined" &&
    "createWritable" in FileSystemFileHandle.prototype;
  if (!canWrite) return inMemory;
  const opened = await openExportDirectory(MEDIA_DIR).catch(() => null);
  if (!opened) return inMemory;
  return {
    discard: async () => {
      opened.release();
      await opened.remove();
    },
    put: async (blob) => {
      const name = crypto.randomUUID();
      try {
        const handle = await opened.dir.getFileHandle(name, { create: true });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return await handle.getFile();
      } catch {
        await opened.dir.removeEntry(name).catch(() => {});
        return blob;
      }
    },
    release: opened.release,
  };
}

export async function pruneExportScratch(): Promise<void> {
  if (typeof navigator.storage?.getDirectory !== "function") return;
  const root = await navigator.storage.getDirectory();
  for (const name of [VIDEO_DIR, MEDIA_DIR]) {
    await pruneExportDirectories(
      await root.getDirectoryHandle(name, { create: true })
    );
  }
}

function holdLock(name: string): () => void {
  if (!("locks" in navigator)) return () => {};
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  void navigator.locks.request(name, () => held);
  return release;
}

// Each export writes to its own directory, which it holds with a Web Lock
// while it runs. The download reads the files after the export ends, so an
// export removes only directories that no export holds and that are older
// than SCRATCH_MAX_AGE_MS.
async function openExportDirectory(parent: string): Promise<ExportDirectory> {
  const root = await navigator.storage.getDirectory();
  const parentDir = await root.getDirectoryHandle(parent, { create: true });
  await pruneExportDirectories(parentDir);
  const name = `${Date.now()}-${crypto.randomUUID()}`;
  const dir = await parentDir.getDirectoryHandle(name, { create: true });
  return {
    dir,
    release: holdLock(LOCK_PREFIX + name),
    remove: () =>
      parentDir.removeEntry(name, { recursive: true }).catch(() => {}),
  };
}

async function pruneExportDirectories(
  parent: FileSystemDirectoryHandle
): Promise<void> {
  const held =
    "locks" in navigator
      ? new Set(
          ((await navigator.locks.query()).held ?? []).map((lock) => lock.name)
        )
      : new Set<string | undefined>();
  const stale: string[] = [];
  for await (const name of parent.keys()) {
    const age = Date.now() - Number.parseInt(name, 10);
    if (!(age < SCRATCH_MAX_AGE_MS) && !held.has(LOCK_PREFIX + name)) {
      stale.push(name);
    }
  }
  await Promise.all(
    stale.map((name) =>
      parent.removeEntry(name, { recursive: true }).catch(() => {})
    )
  );
}
