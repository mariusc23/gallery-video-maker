import { describe, expect, it } from "vitest";

import { makeExifJpeg } from "@/test/exifJpeg";

import {
  captureMetadataFromTags,
  parseExifDate,
  parseIso6709,
  parseIsoDate,
  readImageCaptureMetadata,
} from "./captureMetadata";

describe("readImageCaptureMetadata", () => {
  it("reads the capture time with its offset and the GPS position", async () => {
    const jpeg = makeExifJpeg({
      dateTimeOriginal: "2024:07:04 15:30:12",
      gps: {
        latitude: [37, 19, 54.12],
        latitudeRef: "N",
        longitude: [122, 1, 48.72],
        longitudeRef: "W",
      },
      offsetTimeOriginal: "-07:00",
    });

    const metadata = await readImageCaptureMetadata(
      new File([jpeg], "photo.jpg", { type: "image/jpeg" })
    );

    expect(metadata.takenAt).toBe(Date.UTC(2024, 6, 4, 22, 30, 12));
    expect(metadata.location?.latitude).toBeCloseTo(37.3317, 3);
    expect(metadata.location?.longitude).toBeCloseTo(-122.0302, 3);
  });

  it("returns nothing for a file without EXIF", async () => {
    const metadata = await readImageCaptureMetadata(
      new File(["not an image"], "photo.jpg", { type: "image/jpeg" })
    );
    expect(metadata).toEqual({});
  });
});

describe("parseExifDate", () => {
  it("applies the time offset", () => {
    expect(parseExifDate("2024:01:02 03:04:05", "+02:00")).toBe(
      Date.UTC(2024, 0, 2, 1, 4, 5)
    );
  });

  it("uses local time when there is no offset", () => {
    expect(parseExifDate("2024:01:02 03:04:05")).toBe(
      new Date(2024, 0, 2, 3, 4, 5).getTime()
    );
  });

  it("rejects empty camera dates", () => {
    expect(parseExifDate("0000:00:00 00:00:00")).toBeUndefined();
    expect(parseExifDate("    :  :     :  :  ")).toBeUndefined();
  });
});

describe("parseIsoDate", () => {
  it("reads QuickTime dates with a compact offset", () => {
    expect(parseIsoDate("2024-07-04T15:30:12-0700")).toBe(
      Date.UTC(2024, 6, 4, 22, 30, 12)
    );
  });
});

describe("parseIso6709", () => {
  it("reads latitude and longitude with altitude", () => {
    expect(parseIso6709("+37.3317-122.0302+010.000/")).toEqual({
      latitude: 37.3317,
      longitude: -122.0302,
    });
  });

  it("ignores the empty position that cameras write without a fix", () => {
    expect(parseIso6709("+00.0000+000.0000/")).toBeUndefined();
  });
});

describe("captureMetadataFromTags", () => {
  it("prefers the QuickTime creation date, which keeps the time zone", () => {
    expect(
      captureMetadataFromTags({
        creationTime: new Date(Date.UTC(2024, 6, 4, 23)),
        raw: {
          "com.apple.quicktime.creationdate": "2024-07-04T15:30:12-0700",
          "com.apple.quicktime.location.ISO6709": "+37.3317-122.0302+010.000/",
        },
      })
    ).toEqual({
      location: { latitude: 37.3317, longitude: -122.0302 },
      takenAt: Date.UTC(2024, 6, 4, 22, 30, 12),
    });
  });

  it("reads the location from the binary user data atom", () => {
    const atom = new Uint8Array([
      0,
      18,
      0x15,
      0xc7,
      ...new TextEncoder().encode("+48.8584+002.2945/"),
    ]);
    expect(captureMetadataFromTags({ raw: { "©xyz": atom } }).location).toEqual(
      { latitude: 48.8584, longitude: 2.2945 }
    );
  });

  it("ignores a creation time that was never set", () => {
    expect(
      captureMetadataFromTags({ creationTime: new Date(Date.UTC(1904, 0, 1)) })
        .takenAt
    ).toBeUndefined();
  });
});
