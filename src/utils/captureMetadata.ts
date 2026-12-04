import type { MetadataTags } from "mediabunny";

import type { GeoLocation } from "@/types";

export interface CaptureMetadata {
  location?: GeoLocation;
  takenAt?: number;
}

const EXIF_DATE = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;
const TIME_OFFSET = /^([+-])(\d{2}):?(\d{2})$/;
const ISO_DATE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/;
const ISO_6709 = /([+-]\d{1,2}(?:\.\d+)?)([+-]\d{1,3}(?:\.\d+)?)/;
// JPEG keeps EXIF in the first 64 KiB and HEIC keeps it near the start, so
// a full read of large files is not necessary.
const EXIF_SEARCH_BYTES = 1024 * 1024;
// QuickTime counts from 1904, so a missing creation time can read as 1904.
const EARLIEST_CAPTURE = Date.UTC(1971, 0, 1);

export function captureMetadataFromTags(tags: MetadataTags): CaptureMetadata {
  const raw = tags.raw ?? {};
  const appleDate = rawText(raw["com.apple.quicktime.creationdate"]);
  const takenAt =
    (appleDate ? parseIsoDate(appleDate) : undefined) ??
    plausibleTime(tags.creationTime?.getTime()) ??
    plausibleTime(tags.date?.getTime());

  const location = [
    raw["com.apple.quicktime.location.ISO6709"],
    raw["©xyz"],
    raw["location"],
  ]
    .map(rawText)
    .map((text) => (text ? parseIso6709(text) : undefined))
    .find((value) => value !== undefined);

  return { location, takenAt };
}

export function exifToCaptureMetadata(
  exif: Record<string, unknown> | undefined
): CaptureMetadata {
  if (!exif) return {};
  const dateTime = firstString(exif.DateTimeOriginal, exif.CreateDate);
  const offset = firstString(exif.OffsetTimeOriginal, exif.OffsetTime);
  const takenAt = dateTime ? parseExifDate(dateTime, offset) : undefined;
  return { location: toLocation(exif.latitude, exif.longitude), takenAt };
}

// EXIF stores wall-clock time. Without an offset the local time zone of this
// device is the best guess.
export function parseExifDate(
  dateTime: string,
  offset?: string
): number | undefined {
  const match = EXIF_DATE.exec(dateTime.trim());
  if (!match) return undefined;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const offsetMinutes = offset ? parseOffset(offset) : undefined;
  const time =
    offsetMinutes === undefined
      ? new Date(year, month - 1, day, hour, minute, second).getTime()
      : Date.UTC(year, month - 1, day, hour, minute, second) -
        offsetMinutes * 60_000;
  return plausibleTime(time);
}

export function parseIso6709(value: string): GeoLocation | undefined {
  const match = ISO_6709.exec(value);
  if (!match) return undefined;
  return toLocation(Number(match[1]), Number(match[2]));
}

export function parseIsoDate(value: string): number | undefined {
  const match = ISO_DATE.exec(value.trim());
  if (!match) return undefined;
  const [year, month, day, hour, minute, second] = match
    .slice(1, 7)
    .map(Number);
  const zone = match[7];
  if (!zone) {
    return plausibleTime(
      new Date(year, month - 1, day, hour, minute, second).getTime()
    );
  }
  const offsetMinutes = zone === "Z" ? 0 : parseOffset(zone);
  if (offsetMinutes === undefined) return undefined;
  return plausibleTime(
    Date.UTC(year, month - 1, day, hour, minute, second) -
      offsetMinutes * 60_000
  );
}

export async function readImageCaptureMetadata(
  file: Blob
): Promise<CaptureMetadata> {
  try {
    const { default: exifr } = await import("exifr");
    const head = await file.slice(0, EXIF_SEARCH_BYTES).arrayBuffer();
    const exif = (await exifr.parse(head, {
      exif: true,
      gps: true,
      icc: false,
      ifd1: false,
      iptc: false,
      jfif: false,
      reviveValues: false,
      tiff: true,
      xmp: false,
    })) as Record<string, unknown> | undefined;
    return exifToCaptureMetadata(exif);
  } catch {
    return {};
  }
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string");
}

function isCoordinate(value: unknown, limit: number): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= limit
  );
}

function parseOffset(offset: string): number | undefined {
  const match = TIME_OFFSET.exec(offset.trim());
  if (!match) return undefined;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "-" ? -minutes : minutes;
}

function plausibleTime(time: number | undefined): number | undefined {
  return time !== undefined && Number.isFinite(time) && time >= EARLIEST_CAPTURE
    ? time
    : undefined;
}

function rawText(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (value instanceof Uint8Array) {
    return new TextDecoder("latin1").decode(value);
  }
  return undefined;
}

// Cameras without a GPS fix often write 0, 0.
function toLocation(
  latitude: unknown,
  longitude: unknown
): GeoLocation | undefined {
  if (!isCoordinate(latitude, 90) || !isCoordinate(longitude, 180)) {
    return undefined;
  }
  if (latitude === 0 && longitude === 0) return undefined;
  return { latitude, longitude };
}
