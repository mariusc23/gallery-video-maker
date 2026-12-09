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

const SCRATCH_DIR = "exports";

// Without a save picker, the video goes to the origin private file system and
// not to memory, because a long video is larger than the memory that Safari
// gives a page. The download reads the file after the export returns, so the
// file stays until the next export. Null means that this context cannot write
// to that file system synchronously, which is only possible in a worker.
export async function openScratchFile(): Promise<null | ScratchFile> {
  if (!navigator.storage?.getDirectory) return null;
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(SCRATCH_DIR, { create: true });
  const stale: string[] = [];
  for await (const name of dir.keys()) stale.push(name);
  await Promise.all(stale.map((name) => dir.removeEntry(name).catch(() => {})));
  const handle = await dir.getFileHandle(crypto.randomUUID(), {
    create: true,
  });
  if (!("createSyncAccessHandle" in handle)) {
    await dir.removeEntry(handle.name);
    return null;
  }
  const access = await (
    handle as SyncAccessFileHandle
  ).createSyncAccessHandle();
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    access.close();
  };
  const discard = () => {
    close();
    dir.removeEntry(handle.name).catch(() => {});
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
}
