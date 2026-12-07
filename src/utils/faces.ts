import type { FaceBox, LayoutSlot, Photo } from "@/types";

import { slotAspectRatio } from "./cropUtils";

export interface PixelBox {
  height: number;
  originX: number;
  originY: number;
  width: number;
}

export function faceCenterOf(
  faces: FaceBox[]
): undefined | { x: number; y: number } {
  if (faces.length === 0) return undefined;
  const total = faces.reduce(
    (sum, face) => ({
      x: sum.x + face.x + face.width / 2,
      y: sum.y + face.y + face.height / 2,
    }),
    { x: 0, y: 0 }
  );
  return { x: total.x / faces.length, y: total.y / faces.length };
}

export function faceGroupBox(
  faces: FaceBox[] | undefined
): FaceBox | undefined {
  if (!faces || faces.length === 0) return undefined;
  const left = Math.min(...faces.map((face) => face.x));
  const top = Math.min(...faces.map((face) => face.y));
  const right = Math.max(...faces.map((face) => face.x + face.width));
  const bottom = Math.max(...faces.map((face) => face.y + face.height));
  return { height: bottom - top, width: right - left, x: left, y: top };
}

export function normalizeFaceBoxes(
  boxes: PixelBox[],
  imageWidth: number,
  imageHeight: number
): FaceBox[] {
  return boxes
    .map((box) => {
      const left = clamp01(box.originX / imageWidth);
      const top = clamp01(box.originY / imageHeight);
      const right = clamp01((box.originX + box.width) / imageWidth);
      const bottom = clamp01((box.originY + box.height) / imageHeight);
      return { height: bottom - top, width: right - left, x: left, y: top };
    })
    .filter((face) => face.width > 0 && face.height > 0);
}

// Wider slots go to the photos that need the most width: a group of faces
// side by side needs a wide slot even when the photo itself is portrait.
// Photos that need the same width keep their order.
export function orderPhotosForSlots<T extends Photo | undefined>(
  photos: T[],
  slots: LayoutSlot[],
  frameAspect: number
): T[] {
  const count = Math.min(photos.length, slots.length);
  const slotsByWidth = slots
    .slice(0, count)
    .map((slot, index) => ({
      aspect: slotAspectRatio(slot, frameAspect),
      index,
    }))
    .sort((a, b) => a.aspect - b.aspect)
    .map((slot) => slot.index);
  const photosByDemand = photos
    .slice(0, count)
    .map((photo, index) => ({ demand: widthDemand(photo), index }))
    .sort((a, b) => a.demand - b.demand);

  const ordered = [...photos];
  let rank = 0;
  while (rank < count) {
    let tieEnd = rank + 1;
    while (
      tieEnd < count &&
      photosByDemand[tieEnd].demand - photosByDemand[rank].demand < 1e-6
    ) {
      tieEnd++;
    }
    const tiedSlots = slotsByWidth.slice(rank, tieEnd).sort((a, b) => a - b);
    const tiedPhotos = photosByDemand
      .slice(rank, tieEnd)
      .map((entry) => entry.index)
      .sort((a, b) => a - b);
    tiedSlots.forEach((slotIndex, i) => {
      ordered[slotIndex] = photos[tiedPhotos[i]];
    });
    rank = tieEnd;
  }
  return ordered;
}

export function widthDemand(photo: Photo | undefined): number {
  if (!photo) return 1;
  if (photo.subject) return photo.aspectRatio;
  const group = faceGroupBox(photo.faces);
  if (!group || group.height === 0) return photo.aspectRatio;
  return Math.max(
    photo.aspectRatio,
    (group.width / group.height) * photo.aspectRatio
  );
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
