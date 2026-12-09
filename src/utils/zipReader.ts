import { inflateSync } from "fflate";

const END_SIGNATURE = 0x06054b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP64_END_SIGNATURE = 0x06064b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const MAX_END_LENGTH = 22 + 0xffff;
const OVERFLOW = 0xffffffff;
const STORED = 0;
const DEFLATED = 8;

interface Entry {
  compressedSize: number;
  localOffset: number;
  method: number;
}

// Reads a zip from its central directory, so that only the directory and the
// entries that are asked for are read. A stored entry is a slice of the file
// and is not read at all.
export class ZipReader {
  readonly names: string[];
  private entries: Map<string, Entry>;
  private file: Blob;

  private constructor(file: Blob, entries: Map<string, Entry>) {
    this.file = file;
    this.entries = entries;
    this.names = [...entries.keys()];
  }

  static async open(file: Blob): Promise<ZipReader> {
    const tailStart = Math.max(0, file.size - MAX_END_LENGTH);
    const tail = await bytesAt(file, tailStart, file.size - tailStart);
    // The signature can also occur in the comment after the record, so the
    // record is the one whose comment ends at the end of the file.
    let end = tail.byteLength - 22;
    while (
      end >= 0 &&
      (tail.getUint32(end, true) !== END_SIGNATURE ||
        end + 22 + tail.getUint16(end + 20, true) !== tail.byteLength)
    ) {
      end--;
    }
    if (end < 0) throw new Error("The file is not a zip");

    let count = tail.getUint16(end + 10, true);
    let directorySize = tail.getUint32(end + 12, true);
    let directoryOffset = tail.getUint32(end + 16, true);
    const locator = end - 20;
    if (
      locator >= 0 &&
      tail.getUint32(locator, true) === ZIP64_LOCATOR_SIGNATURE
    ) {
      const zip64End = await bytesAt(file, u64(tail, locator + 8), 56);
      if (zip64End.getUint32(0, true) !== ZIP64_END_SIGNATURE) {
        throw new Error("The zip has a broken ZIP64 record");
      }
      count = u64(zip64End, 32);
      directorySize = u64(zip64End, 40);
      directoryOffset = u64(zip64End, 48);
    }

    const directory = await bytesAt(file, directoryOffset, directorySize);
    try {
      return new ZipReader(file, readDirectory(directory, count));
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      throw new Error("The zip has a broken central directory", {
        cause: error,
      });
    }
  }

  async blob(name: string): Promise<Blob | null> {
    const entry = this.entries.get(name);
    if (!entry) return null;
    const header = await bytesAt(this.file, entry.localOffset, 30);
    if (header.getUint32(0, true) !== LOCAL_SIGNATURE) {
      throw new Error(`The zip entry ${name} has a broken header`);
    }
    const start =
      entry.localOffset +
      30 +
      header.getUint16(26, true) +
      header.getUint16(28, true);
    const data = this.file.slice(start, start + entry.compressedSize);
    if (entry.method === STORED) return data;
    if (entry.method === DEFLATED) {
      return new Blob([inflateSync(new Uint8Array(await data.arrayBuffer()))]);
    }
    throw new Error(
      `The zip entry ${name} uses compression method ${entry.method}`
    );
  }

  async text(name: string): Promise<null | string> {
    return (await this.blob(name))?.text() ?? null;
  }
}

async function bytesAt(
  file: Blob,
  offset: number,
  length: number
): Promise<DataView> {
  if (offset + length > file.size) {
    throw new Error("The zip is shorter than its directory says");
  }
  return new DataView(await file.slice(offset, offset + length).arrayBuffer());
}

function readDirectory(directory: DataView, count: number): Map<string, Entry> {
  const decoder = new TextDecoder();
  const entries = new Map<string, Entry>();
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (directory.getUint32(at, true) !== CENTRAL_SIGNATURE) {
      throw new Error("The zip has a broken central directory");
    }
    const nameLength = directory.getUint16(at + 28, true);
    const extraLength = directory.getUint16(at + 30, true);
    const commentLength = directory.getUint16(at + 32, true);
    const name = decoder.decode(
      new Uint8Array(
        directory.buffer,
        directory.byteOffset + at + 46,
        nameLength
      )
    );
    const sizes = {
      compressedSize: directory.getUint32(at + 20, true),
      localOffset: directory.getUint32(at + 42, true),
      size: directory.getUint32(at + 24, true),
    };
    readZip64Extra(directory, at + 46 + nameLength, extraLength, sizes);
    entries.set(name, {
      compressedSize: sizes.compressedSize,
      localOffset: sizes.localOffset,
      method: directory.getUint16(at + 10, true),
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

// The ZIP64 extra field holds, in this order, each of these values that is
// 0xFFFFFFFF in the record.
function readZip64Extra(
  view: DataView,
  start: number,
  length: number,
  sizes: { compressedSize: number; localOffset: number; size: number }
): void {
  for (let at = start; at + 4 <= start + length;) {
    const id = view.getUint16(at, true);
    const fieldLength = view.getUint16(at + 2, true);
    if (id === 0x0001) {
      let field = at + 4;
      for (const key of ["size", "compressedSize", "localOffset"] as const) {
        if (sizes[key] !== OVERFLOW) continue;
        sizes[key] = u64(view, field);
        field += 8;
      }
      return;
    }
    at += 4 + fieldLength;
  }
}

function u64(view: DataView, at: number): number {
  return Number(view.getBigUint64(at, true));
}
