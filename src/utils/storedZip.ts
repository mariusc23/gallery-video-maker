const ZIP64_LIMIT = 0xffffffff;
const MAX_ENTRIES = 0xffff;
const UTF8_NAMES = 0x0800;
const VERSION = 20;
const VERSION_ZIP64 = 45;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

interface CentralRecord {
  crc: number;
  name: Uint8Array;
  offset: number;
  size: number;
}

class Writer {
  readonly length: number;
  private at = 0;
  private buffer: Uint8Array<ArrayBuffer>;
  private view: DataView;

  constructor(length: number) {
    this.length = length;
    this.buffer = new Uint8Array(length);
    this.view = new DataView(this.buffer.buffer);
  }

  bytes(data: Uint8Array): void {
    this.buffer.set(data, this.at);
    this.at += data.length;
  }

  done(): Uint8Array<ArrayBuffer> {
    if (this.at !== this.length) {
      throw new Error(`Wrote ${this.at} of ${this.length} zip header bytes`);
    }
    return this.buffer;
  }

  u16(value: number): void {
    this.view.setUint16(this.at, value, true);
    this.at += 2;
  }

  u32(value: number): void {
    this.view.setUint32(this.at, value, true);
    this.at += 4;
  }

  u64(value: number): void {
    this.view.setBigUint64(this.at, BigInt(value), true);
    this.at += 8;
  }
}

// Builds a zip from blobs without copying them: the result refers to each
// blob, so the files of a large library stay on disk. Entries are stored, not
// compressed, because photos and videos are compressed already. Sizes and
// offsets from 4 GB go in ZIP64 records.
export class StoredZip {
  private central: CentralRecord[] = [];
  private date: number;
  private limit: number;
  private offset = 0;
  private parts: BlobPart[] = [];
  private time: number;

  constructor({ now = new Date(), zip64Limit = ZIP64_LIMIT } = {}) {
    this.limit = zip64Limit;
    this.time =
      (now.getHours() << 11) |
      (now.getMinutes() << 5) |
      Math.floor(now.getSeconds() / 2);
    this.date =
      ((Math.max(1980, now.getFullYear()) - 1980) << 9) |
      ((now.getMonth() + 1) << 5) |
      now.getDate();
  }

  async add(path: string, data: Blob | string): Promise<void> {
    const blob = typeof data === "string" ? new Blob([data]) : data;
    const name = new TextEncoder().encode(path);
    const crc = await crc32(blob);
    const size = blob.size;
    const zip64 = size >= this.limit;
    const header = new Writer(30 + name.length + (zip64 ? 20 : 0));
    header.u32(0x04034b50);
    this.sharedFields(header, { crc, name, size, zip64 });
    header.u16(zip64 ? 20 : 0);
    header.bytes(name);
    if (zip64) {
      header.u16(0x0001);
      header.u16(16);
      header.u64(size);
      header.u64(size);
    }
    this.central.push({ crc, name, offset: this.offset, size });
    this.parts.push(header.done(), blob);
    this.offset += header.length + size;
  }

  finish(): Blob {
    const start = this.offset;
    const records = this.central.map((entry) => this.centralRecord(entry));
    const size = records.reduce((sum, record) => sum + record.length, 0);
    const count = this.central.length;
    const zip64 =
      count >= MAX_ENTRIES || start >= this.limit || size >= this.limit;
    const end = new Writer(22 + (zip64 ? 76 : 0));
    if (zip64) {
      end.u32(0x06064b50);
      end.u64(44);
      end.u16(VERSION_ZIP64);
      end.u16(VERSION_ZIP64);
      end.u32(0);
      end.u32(0);
      end.u64(count);
      end.u64(count);
      end.u64(size);
      end.u64(start);
      end.u32(0x07064b50);
      end.u32(0);
      end.u64(start + size);
      end.u32(1);
    }
    end.u32(0x06054b50);
    end.u16(0);
    end.u16(0);
    end.u16(Math.min(count, MAX_ENTRIES));
    end.u16(Math.min(count, MAX_ENTRIES));
    end.u32(this.fit(size));
    end.u32(this.fit(start));
    end.u16(0);
    return new Blob([...this.parts, ...records, end.done()], {
      type: "application/zip",
    });
  }

  private centralRecord({ crc, name, offset, size }: CentralRecord) {
    const large = [size, size, offset].filter((value) => value >= this.limit);
    const zip64 = large.length > 0;
    const record = new Writer(
      46 + name.length + (zip64 ? 4 + large.length * 8 : 0)
    );
    record.u32(0x02014b50);
    record.u16(VERSION_ZIP64);
    this.sharedFields(record, { crc, name, size, zip64 });
    record.u16(zip64 ? 4 + large.length * 8 : 0);
    record.u16(0);
    record.u16(0);
    record.u16(0);
    record.u32(0);
    record.u32(this.fit(offset));
    record.bytes(name);
    if (zip64) {
      record.u16(0x0001);
      record.u16(large.length * 8);
      for (const value of large) record.u64(value);
    }
    return record.done();
  }

  private fit(value: number): number {
    return value >= this.limit ? ZIP64_LIMIT : value;
  }

  private sharedFields(
    writer: Writer,
    entry: { crc: number; name: Uint8Array; size: number; zip64: boolean }
  ): void {
    writer.u16(entry.zip64 ? VERSION_ZIP64 : VERSION);
    writer.u16(UTF8_NAMES);
    writer.u16(0);
    writer.u16(this.time);
    writer.u16(this.date);
    writer.u32(entry.crc);
    writer.u32(this.fit(entry.size));
    writer.u32(this.fit(entry.size));
    writer.u16(entry.name.length);
  }
}

export async function crc32(blob: Blob): Promise<number> {
  let crc = 0xffffffff;
  const reader = blob.stream().getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    for (let i = 0; i < value.length; i++) {
      crc = CRC_TABLE[(crc ^ value[i]) & 0xff] ^ (crc >>> 8);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
