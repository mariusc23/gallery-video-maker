export interface ExifFixture {
  dateTimeOriginal?: string;
  gps?: {
    latitude: [number, number, number];
    latitudeRef: "N" | "S";
    longitude: [number, number, number];
    longitudeRef: "E" | "W";
  };
  offsetTimeOriginal?: string;
}

interface Entry {
  tag: number;
  type: "ascii" | "long" | "rational";
  value: number[] | string;
}

const TIFF_HEADER_SIZE = 8;

// A JPEG that holds only an EXIF segment. Readers scan the segments, so no
// image data is necessary.
export function makeExifJpeg(fixture: ExifFixture): Uint8Array<ArrayBuffer> {
  const exifEntries: Entry[] = [];
  if (fixture.dateTimeOriginal) {
    exifEntries.push({
      tag: 0x9003,
      type: "ascii",
      value: fixture.dateTimeOriginal,
    });
  }
  if (fixture.offsetTimeOriginal) {
    exifEntries.push({
      tag: 0x9011,
      type: "ascii",
      value: fixture.offsetTimeOriginal,
    });
  }
  const gpsEntries: Entry[] = fixture.gps
    ? [
        { tag: 0x0001, type: "ascii", value: fixture.gps.latitudeRef },
        { tag: 0x0002, type: "rational", value: fixture.gps.latitude },
        { tag: 0x0003, type: "ascii", value: fixture.gps.longitudeRef },
        { tag: 0x0004, type: "rational", value: fixture.gps.longitude },
      ]
    : [];

  const ifd0Size = ifdSize(2, []);
  const exifOffset = TIFF_HEADER_SIZE + ifd0Size;
  const gpsOffset = exifOffset + ifdSize(exifEntries.length, exifEntries);
  const ifd0: Entry[] = [
    { tag: 0x8769, type: "long", value: [exifOffset] },
    { tag: 0x8825, type: "long", value: [gpsOffset] },
  ];

  const tiff = [
    0x49,
    0x49,
    0x2a,
    0x00,
    ...u32(TIFF_HEADER_SIZE),
    ...writeIfd(ifd0, TIFF_HEADER_SIZE),
    ...writeIfd(exifEntries, exifOffset),
    ...writeIfd(gpsEntries, gpsOffset),
  ];
  const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  const length = payload.length + 2;
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe1,
    length >> 8,
    length & 0xff,
    ...payload,
    0xff,
    0xd9,
  ]);
}

function dataSize(entry: Entry): number {
  if (entry.type === "ascii") return (entry.value as string).length + 1;
  if (entry.type === "long") return 4 * entry.value.length;
  return 8 * entry.value.length;
}

function encode(entry: Entry): number[] {
  if (entry.type === "ascii") {
    return [...(entry.value as string)].map((c) => c.charCodeAt(0)).concat(0);
  }
  const values = entry.value as number[];
  if (entry.type === "long") return values.flatMap(u32);
  return values.flatMap((value) => [
    ...u32(Math.round(value * 1000)),
    ...u32(1000),
  ]);
}

function ifdSize(count: number, entries: Entry[]): number {
  const outOfLine = entries
    .map(dataSize)
    .filter((size) => size > 4)
    .reduce((sum, size) => sum + size, 0);
  return 2 + 12 * count + 4 + outOfLine;
}

function u16(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff];
}

function u32(value: number): number[] {
  return [
    value & 0xff,
    (value >> 8) & 0xff,
    (value >> 16) & 0xff,
    (value >>> 24) & 0xff,
  ];
}

function writeIfd(entries: Entry[], offset: number): number[] {
  const head: number[] = [entries.length & 0xff, entries.length >> 8];
  const data: number[] = [];
  let dataOffset = offset + 2 + 12 * entries.length + 4;
  for (const entry of entries) {
    const bytes = encode(entry);
    const type = { ascii: 2, long: 4, rational: 5 }[entry.type];
    const count =
      entry.type === "ascii"
        ? (entry.value as string).length + 1
        : entry.value.length;
    head.push(...u16(entry.tag), ...u16(type), ...u32(count));
    if (bytes.length <= 4) {
      head.push(...bytes, ...Array(4 - bytes.length).fill(0));
    } else {
      head.push(...u32(dataOffset));
      data.push(...bytes);
      dataOffset += bytes.length;
    }
  }
  return [...head, 0, 0, 0, 0, ...data];
}
