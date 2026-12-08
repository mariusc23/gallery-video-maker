import type { StreamTargetChunk } from "mediabunny";

export interface FileStream {
  discard(): void;
  stream: WritableStream<StreamTargetChunk>;
}

export interface SavedFile {
  name: string;
  size: number;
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
