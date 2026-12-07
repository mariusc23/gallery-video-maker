import type { FaceBox, LayoutSlot, Photo, SlotCropConfig } from "@/types";

import { DEFAULT_SLOT_CROP } from "@/types";

import { PLAIN_SLOTS, slotBox, type SlotLook } from "./slotBoxes";

export interface FaceSpan {
  end: number;
  start: number;
  weight: number;
}

// Detectors box the face without hair and chin, so a crop at the box edge
// still looks cut.
const FACE_MARGIN = 0.15;
const EPSILON = 1e-6;

/**
 * Calculate destination rectangle for 'contain' mode (letterboxing)
 */
export function calculateContainDestRect(
  imgWidth: number,
  imgHeight: number,
  targetWidth: number,
  targetHeight: number
): { destH: number; destW: number; destX: number; destY: number } {
  const imgAspect = imgWidth / imgHeight;
  const targetAspect = targetWidth / targetHeight;

  let destW: number;
  let destH: number;

  if (imgAspect > targetAspect) {
    // Image is wider - fit to width, letterbox top/bottom
    destW = targetWidth;
    destH = targetWidth / imgAspect;
  } else {
    // Image is taller - fit to height, letterbox sides
    destH = targetHeight;
    destW = targetHeight * imgAspect;
  }

  const destX = (targetWidth - destW) / 2;
  const destY = (targetHeight - destH) / 2;

  return { destH, destW, destX, destY };
}

/**
 * Calculate source rectangle for canvas drawImage with crop config
 */
export function calculateCropSourceRect(
  cropConfig: SlotCropConfig,
  imgWidth: number,
  imgHeight: number,
  targetWidth: number,
  targetHeight: number
): { sourceH: number; sourceW: number; sourceX: number; sourceY: number } {
  const imgAspect = imgWidth / imgHeight;
  const targetAspect = targetWidth / targetHeight;

  if (cropConfig.objectFit === "contain") {
    // For contain, we draw the full image
    return {
      sourceH: imgHeight,
      sourceW: imgWidth,
      sourceX: 0,
      sourceY: 0,
    };
  }

  // Cover mode
  let sourceW: number;
  let sourceH: number;
  let sourceX: number;
  let sourceY: number;

  if (imgAspect > targetAspect) {
    // Image is wider - crop sides
    sourceH = imgHeight;
    sourceW = imgHeight * targetAspect;

    // Available pan range is (imgWidth - sourceW)
    const maxOffsetX = (imgWidth - sourceW) / 2;
    sourceX = (imgWidth - sourceW) / 2 + cropConfig.offsetX * maxOffsetX;
    sourceY = 0;
  } else {
    // Image is taller - crop top/bottom
    sourceW = imgWidth;
    sourceH = imgWidth / targetAspect;

    // Available pan range is (imgHeight - sourceH)
    const maxOffsetY = (imgHeight - sourceH) / 2;
    sourceX = 0;
    sourceY = (imgHeight - sourceH) / 2 + cropConfig.offsetY * maxOffsetY;
  }

  return { sourceH, sourceW, sourceX, sourceY };
}

/**
 * Calculate crop offset to center on a face position.
 * @param faceCenter - Normalized face position (0-1)
 * @param photoAspect - Photo width/height ratio
 * @param slotAspect - Slot width/height ratio
 * @returns offsetX, offsetY for SlotCropConfig (-1 to 1)
 */
export function calculateFaceCropOffset(
  faceCenter: { x: number; y: number },
  photoAspect: number,
  slotAspect: number
): { offsetX: number; offsetY: number } {
  let offsetX = 0;
  let offsetY = 0;

  if (photoAspect > slotAspect) {
    // Photo is wider than slot - can pan horizontally
    // faceCenter.x: 0.5 = centered (offset 0), 0 = left (offset -1), 1 = right (offset 1)
    offsetX = (faceCenter.x - 0.5) * 2;
  } else {
    // Photo is taller than slot - can pan vertically
    offsetY = (faceCenter.y - 0.5) * 2;
  }

  return {
    offsetX: clampOffset(offsetX),
    offsetY: clampOffset(offsetY),
  };
}

/**
 * Clamp offset values to valid range
 */
export function clampOffset(offset: number): number {
  return Math.max(-1, Math.min(1, offset));
}

export function faceAwareCropOffset(
  faces: FaceBox[],
  photoAspect: number,
  slotAspect: number
): { offsetX: number; offsetY: number } {
  if (faces.length === 0 || photoAspect === slotAspect) {
    return { offsetX: 0, offsetY: 0 };
  }
  const weights = faces.map((face) => face.width * face.height);
  if (photoAspect > slotAspect) {
    const spans = faces.map((face, i) =>
      padSpan(face.x, face.width, weights[i])
    );
    return {
      offsetX: windowOffset(spans, slotAspect / photoAspect),
      offsetY: 0,
    };
  }
  const spans = faces.map((face, i) =>
    padSpan(face.y, face.height, weights[i])
  );
  return {
    offsetX: 0,
    offsetY: windowOffset(spans, photoAspect / slotAspect),
  };
}

/**
 * Calculate CSS styles for rendering a photo with crop config (for preview)
 */
export function getCropStyles(cropConfig: SlotCropConfig): React.CSSProperties {
  if (cropConfig.objectFit === "contain") {
    return {
      height: "100%",
      objectFit: "contain",
      width: "100%",
    };
  }

  // Cover mode with offset
  // Convert offset from -1..1 to percentage for object-position
  // At 0: 50% (centered)
  // At -1: 0% (show left/top edge)
  // At +1: 100% (show right/bottom edge)
  const posX = 50 + cropConfig.offsetX * 50;
  const posY = 50 + cropConfig.offsetY * 50;

  return {
    height: "100%",
    objectFit: "cover",
    objectPosition: `${posX}% ${posY}%`,
    width: "100%",
  };
}

export function getInitialSlotCrop(
  photo: Photo | undefined,
  slotAspect: number
): SlotCropConfig {
  const faces = photoFaces(photo);
  if (!photo || faces.length === 0) {
    return { ...DEFAULT_SLOT_CROP };
  }

  const { offsetX, offsetY } = faceAwareCropOffset(
    faces,
    photo.aspectRatio,
    slotAspect
  );

  return {
    ...DEFAULT_SLOT_CROP,
    offsetX,
    offsetY,
  };
}

/**
 * Get crop config for a specific slot, with fallback to defaults
 */
export function getSlotCropConfig(
  slotCrops: SlotCropConfig[] | undefined,
  slotIndex: number
): SlotCropConfig {
  return slotCrops?.[slotIndex] ?? DEFAULT_SLOT_CROP;
}

// Picks where a window of the given size (0-1) starts along one axis. In
// order of priority: keep the largest face whole (or its center, when it is
// larger than the window), cut through no other face, show as many faces as
// possible, stay near the faces' center (or the largest face's center when
// the whole group cannot fit).
export function placeWindow(spans: FaceSpan[], size: number): number {
  const maxStart = Math.max(0, 1 - size);
  if (spans.length === 0 || maxStart === 0) return 0;

  const largest = spans.reduce((a, b) => (b.weight > a.weight ? b : a));
  const groupStart = Math.min(...spans.map((span) => span.start));
  const groupEnd = Math.max(...spans.map((span) => span.end));
  const target =
    groupEnd - groupStart <= size
      ? (groupStart + groupEnd) / 2
      : (largest.start + largest.end) / 2;

  const candidates = [target - size / 2, 0, maxStart];
  for (const span of spans) {
    candidates.push(span.start, span.end - size, span.end, span.start - size);
  }

  let best: undefined | { score: number[]; start: number };
  for (const candidate of candidates) {
    const start = Math.min(maxStart, Math.max(0, candidate));
    const score = scoreWindow(spans, largest, start, size, target);
    if (!best || compareScores(score, best.score) < 0) {
      best = { score, start };
    }
  }
  return best?.start ?? 0;
}

export function slotAspectRatio(
  slot: LayoutSlot,
  frameAspect: number,
  look: SlotLook = PLAIN_SLOTS
): number {
  const { rect } = slotBox(
    slot,
    { height: 1000, width: 1000 * frameAspect },
    look
  );
  return rect.width / rect.height;
}

function compareScores(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > EPSILON) return a[i] - b[i];
  }
  return 0;
}

function padSpan(start: number, length: number, weight: number): FaceSpan {
  const margin = length * FACE_MARGIN;
  return {
    end: Math.min(1, start + length + margin),
    start: Math.max(0, start - margin),
    weight,
  };
}

function photoFaces(photo: Photo | undefined): FaceBox[] {
  if (photo?.subject) return [{ ...photo.subject, height: 0, width: 0 }];
  if (photo?.faces && photo.faces.length > 0) return photo.faces;
  if (photo?.faceCenter) {
    return [{ ...photo.faceCenter, height: 0, width: 0 }];
  }
  return [];
}

function scoreWindow(
  spans: FaceSpan[],
  largest: FaceSpan,
  start: number,
  size: number,
  target: number
): number[] {
  const end = start + size;
  const inside = (span: FaceSpan) =>
    span.start >= start - EPSILON && span.end <= end + EPSILON;
  const cut = (span: FaceSpan) =>
    !inside(span) && span.end > start + EPSILON && span.start < end - EPSILON;
  const largestFits = largest.end - largest.start <= size + EPSILON;
  const center = (largest.start + largest.end) / 2;
  const losesLargest = largestFits
    ? !inside(largest)
    : center < start || center > end;
  return [
    losesLargest ? 1 : 0,
    spans
      .filter((span) => cut(span) && (largestFits || span !== largest))
      .reduce((sum, span) => sum + span.weight, 0),
    -spans.filter(inside).reduce((sum, span) => sum + span.weight, 0),
    Math.abs(start + size / 2 - target),
  ];
}

function windowOffset(spans: FaceSpan[], size: number): number {
  if (size >= 1) return 0;
  const start = placeWindow(spans, size);
  return clampOffset((start / (1 - size)) * 2 - 1);
}
