import type { MotionFrame, Photo, SlotCropConfig, SlotMotion } from "@/types";

import { clampOffset } from "./cropUtils";
import { faceMotion } from "./faceMotion";

export type MotionPreset = "dynamic" | "faces" | "gentle" | "none";

const PRESET_SCALE: Record<"dynamic" | "gentle", number> = {
  dynamic: 1.2,
  gentle: 1.08,
};

// Even variants zoom in toward the subject and odd variants zoom out from it,
// so that consecutive slots do not all move the same way.
export function createSlotMotion(
  preset: MotionPreset,
  crop: SlotCropConfig,
  photo: Photo | undefined,
  variant: number,
  slotAspect = 16 / 9
): SlotMotion | undefined {
  if (preset === "none") return undefined;
  if (preset === "faces") return faceMotion(crop, photo, slotAspect, variant);
  const wide = { offsetX: crop.offsetX, offsetY: crop.offsetY, scale: 1 };
  const close = { ...subjectOffset(photo), scale: PRESET_SCALE[preset] };
  return variant % 2 === 0
    ? { end: close, start: wide }
    : { end: wide, start: close };
}

// Frame values that came from the old crop or the old subject follow them to
// the new ones. Other values were set by hand and stay.
export function moveMotion(
  motion: SlotMotion,
  from: { crop: SlotCropConfig; photo: Photo | undefined },
  to: { crop: SlotCropConfig; photo: Photo | undefined }
): SlotMotion {
  const fromSubject = subjectOffset(from.photo);
  const toSubject = subjectOffset(to.photo);
  const move = (value: number, axis: "offsetX" | "offsetY"): number => {
    if (value === from.crop[axis]) return to.crop[axis];
    if (value === fromSubject[axis]) return toSubject[axis];
    return value;
  };
  const moveFrame = (frame: MotionFrame): MotionFrame => ({
    ...frame,
    offsetX: move(frame.offsetX, "offsetX"),
    offsetY: move(frame.offsetY, "offsetY"),
  });
  return { end: moveFrame(motion.end), start: moveFrame(motion.start) };
}

export function subjectCenter(photo: Photo | undefined): {
  x: number;
  y: number;
} {
  const faces = photo?.faces;
  if (faces && faces.length > 0) {
    const left = Math.min(...faces.map((face) => face.x));
    const top = Math.min(...faces.map((face) => face.y));
    const right = Math.max(...faces.map((face) => face.x + face.width));
    const bottom = Math.max(...faces.map((face) => face.y + face.height));
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  }
  return photo?.faceCenter ?? { x: 0.5, y: 0.5 };
}

function subjectOffset(photo: Photo | undefined): {
  offsetX: number;
  offsetY: number;
} {
  const focus = subjectCenter(photo);
  return {
    offsetX: clampOffset((focus.x - 0.5) * 2),
    offsetY: clampOffset((focus.y - 0.5) * 2),
  };
}
