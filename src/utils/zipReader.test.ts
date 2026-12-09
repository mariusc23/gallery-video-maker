import { strToU8, Zip, ZipDeflate, ZipPassThrough, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { StoredZip } from "./storedZip";
import { ZipReader } from "./zipReader";

async function contents(reader: ZipReader): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const name of reader.names) result[name] = (await reader.text(name))!;
  return result;
}

// The project files that earlier versions saved, with a data descriptor after
// each streamed entry.
function streamedZip(entries: Record<string, string>, deflate: string[]) {
  const chunks: Uint8Array[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    chunks.push(chunk);
  });
  for (const [name, text] of Object.entries(entries)) {
    const entry = deflate.includes(name)
      ? new ZipDeflate(name, { level: 6 })
      : new ZipPassThrough(name);
    zip.add(entry);
    entry.push(strToU8(text));
    entry.push(new Uint8Array(0), true);
  }
  zip.end();
  return new Blob(chunks.map((chunk) => new Uint8Array(chunk)));
}

describe("a zip reader", () => {
  it("reads the entries of a stored zip", async () => {
    const zip = new StoredZip();
    await zip.add("project.json", '{"version":2}');
    await zip.add("photos/p1.jpg", new Blob(["photo bytes"]));

    const reader = await ZipReader.open(zip.finish());

    expect(await contents(reader)).toEqual({
      "photos/p1.jpg": "photo bytes",
      "project.json": '{"version":2}',
    });
  });

  it("reads ZIP64 records", async () => {
    const zip = new StoredZip({ zip64Limit: 8 });
    await zip.add("small.txt", "tiny");
    await zip.add("large.txt", "larger than the limit");
    await zip.add("after.txt", "after the limit");

    const reader = await ZipReader.open(zip.finish());

    expect(await contents(reader)).toEqual({
      "after.txt": "after the limit",
      "large.txt": "larger than the limit",
      "small.txt": "tiny",
    });
  });

  it("reads deflated entries", async () => {
    const zip = new Blob([
      zipSync({ "project.json": strToU8('{"photos":[]}'.repeat(20)) }),
    ]);

    const reader = await ZipReader.open(zip);

    expect(await reader.text("project.json")).toBe('{"photos":[]}'.repeat(20));
  });

  it("reads project files that earlier versions streamed", async () => {
    const zip = streamedZip(
      {
        "photos/p1.jpg": "photo bytes",
        "photos/p1.thumb": "data:image/jpeg;base64,AAAA",
        "project.json": '{"version":2}',
      },
      ["project.json", "photos/p1.thumb"]
    );

    const reader = await ZipReader.open(zip);

    expect(await contents(reader)).toEqual({
      "photos/p1.jpg": "photo bytes",
      "photos/p1.thumb": "data:image/jpeg;base64,AAAA",
      "project.json": '{"version":2}',
    });
  });

  it("gives no blob for a name that is not in the zip", async () => {
    const reader = await ZipReader.open(new StoredZip().finish());

    expect(await reader.blob("missing")).toBeNull();
  });

  it("finds the end record when the comment holds its signature", async () => {
    const zip = new StoredZip();
    await zip.add("project.json", "{}");
    const bytes = new Uint8Array(await zip.finish().arrayBuffer());
    const comment = new Uint8Array(30);
    new DataView(comment.buffer).setUint32(4, 0x06054b50, true);
    new DataView(bytes.buffer).setUint16(
      bytes.length - 2,
      comment.length,
      true
    );

    const reader = await ZipReader.open(new Blob([bytes, comment]));

    expect(await reader.text("project.json")).toBe("{}");
  });

  it("refuses a directory with more entries than it holds", async () => {
    const zip = new StoredZip();
    await zip.add("project.json", "{}");
    const bytes = new Uint8Array(await zip.finish().arrayBuffer());
    const view = new DataView(bytes.buffer);
    view.setUint16(bytes.length - 12, 5, true);
    view.setUint16(bytes.length - 14, 5, true);

    await expect(ZipReader.open(new Blob([bytes]))).rejects.toThrow(
      "The zip has a broken central directory"
    );
  });

  it("refuses a file that is not a zip", async () => {
    await expect(ZipReader.open(new Blob(["not a zip"]))).rejects.toThrow(
      "The file is not a zip"
    );
  });
});
