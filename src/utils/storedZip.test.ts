import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { crc32, StoredZip } from "./storedZip";

async function unzipped(zip: Blob): Promise<Record<string, string>> {
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  return Object.fromEntries(
    Object.entries(files).map(([name, data]) => [name, strFromU8(data)])
  );
}

describe("crc32", () => {
  it("matches the check value of the zip checksum", async () => {
    expect(await crc32(new Blob(["123456789"]))).toBe(0xcbf43926);
  });
});

describe("a stored zip", () => {
  it("holds each blob under its path", async () => {
    const zip = new StoredZip();
    await zip.add("Bundle/Info.fcpxml", "<fcpxml/>");
    await zip.add("Bundle/Media/Café.jpg", new Blob(["photo bytes"]));
    await zip.add("Bundle/Media/empty.png", new Blob([]));

    expect(await unzipped(zip.finish())).toEqual({
      "Bundle/Info.fcpxml": "<fcpxml/>",
      "Bundle/Media/Café.jpg": "photo bytes",
      "Bundle/Media/empty.png": "",
    });
  });

  it("is a zip with no entries when nothing is added", async () => {
    const zip = new StoredZip().finish();

    expect(zip.size).toBe(22);
    expect(await unzipped(zip)).toEqual({});
  });

  it("writes ZIP64 records for sizes and offsets past the limit", async () => {
    const zip = new StoredZip({ zip64Limit: 8 });
    await zip.add("small.txt", "tiny");
    await zip.add("large.txt", "larger than the limit");
    await zip.add("after.txt", "after the limit");
    const blob = zip.finish();

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(bytes.length - 22 - 20, true)).toBe(0x07064b50);
    expect(await unzipped(blob)).toEqual({
      "after.txt": "after the limit",
      "large.txt": "larger than the limit",
      "small.txt": "tiny",
    });
  });
});
