import type {
  MotionFrame,
  ObjectFit,
  Photo,
  SlotCropConfig,
  SlotMotion,
} from "@/types";

import { clampOffset } from "./cropUtils";
import { faceMotion, framingAround } from "./faceMotion";
import { clampScale, type Size, stillFraming, viewportRect } from "./framing";

export type MotionPreset = "dynamic" | "faces" | "gentle" | "none";

interface MotionLimits {
  pan: number; // largest move of the view, as a share of the view at scale 1
  zoom: number;
}

// Limits for a photo that fills the frame. A smaller slot gets less, because
// the same zoom or pan looks larger in a small slot.
const MOTION_LIMITS: Record<Exclude<MotionPreset, "none">, MotionLimits> = {
  dynamic: { pan: 0.1, zoom: 1.2 },
  faces: { pan: 0.3, zoom: 1.3 },
  gentle: { pan: 0.05, zoom: 1.08 },
};
const MIN_SLOT_SIZE = 0.35;

// Even variants zoom in toward the subject and odd variants zoom out from it.
// Callers give all slots of a slide one variant, so that a collage moves as
// one and the direction changes from slide to slide.
export function createSlotMotion(
  preset: MotionPreset,
  crop: SlotCropConfig,
  photo: Photo | undefined,
  variant: number,
  slotAspect = 16 / 9,
  slotShare = 1
): SlotMotion | undefined {
  if (preset === "none") return undefined;
  const limits = MOTION_LIMITS[preset];
  const forward =
    preset === "faces"
      ? faceMotion(crop, photo, slotAspect)
      : {
          end: { ...subjectOffset(photo), scale: limits.zoom },
          start: { offsetX: crop.offsetX, offsetY: crop.offsetY, scale: 1 },
        };
  const motion = photo
    ? limitMotion(forward, {
        fit: crop.objectFit,
        limits,
        photo,
        size: slotSize(slotShare),
        slotAspect,
      })
    : forward;
  return variant % 2 === 0 ? motion : { end: motion.start, start: motion.end };
}

// The zoom of both frames stays under the limit. When the view moves farther
// than the limit allows, the end frame comes back toward the start frame.
export function limitMotion(
  motion: SlotMotion,
  {
    fit,
    limits,
    photo,
    size,
    slotAspect,
  }: {
    fit: ObjectFit;
    limits: MotionLimits;
    photo: Size;
    size: number;
    slotAspect: number;
  }
): SlotMotion {
  const maxScale = 1 + (limits.zoom - 1) * size;
  const start = {
    ...motion.start,
    scale: Math.min(motion.start.scale, maxScale),
  };
  const end = { ...motion.end, scale: Math.min(motion.end.scale, maxScale) };
  const target = { height: 1, width: slotAspect };
  const wide = viewportRect(
    fit,
    { offsetX: 0, offsetY: 0, scale: 1 },
    photo,
    target
  );
  const from = viewCenter(viewportRect(fit, start, photo, target));
  const to = viewCenter(viewportRect(fit, end, photo, target));
  const limitX = limits.pan * size * wide.width;
  const limitY = limits.pan * size * wide.height;
  const moveX = clampMagnitude(to.x - from.x, limitX);
  const moveY = clampMagnitude(to.y - from.y, limitY);
  if (moveX === to.x - from.x && moveY === to.y - from.y) return { end, start };
  return {
    end: framingAround(
      photo,
      slotAspect,
      {
        x: (from.x + moveX) / photo.width,
        y: (from.y + moveY) / photo.height,
      },
      end.scale,
      fit
    ),
    start,
  };
}

// Motion starts on the still framing. From a zoomed still, the motion zooms
// in a small amount on the same view, or out at the largest zoom. It does not
// pan, because a pan can move away from the view that the user chose.
export function motionFromStill(
  crop: SlotCropConfig,
  photo: Photo | undefined,
  slotAspect = 16 / 9
): SlotMotion | undefined {
  const start = stillFraming(crop);
  if (start.scale === 1) {
    return createSlotMotion("gentle", crop, photo, 0, slotAspect);
  }
  const zoom = MOTION_LIMITS.gentle.zoom;
  const closer = clampScale(start.scale * zoom);
  return {
    end: {
      ...start,
      scale: closer > start.scale ? closer : start.scale / zoom,
    },
    start,
  };
}

// Frame values that came from the old crop or the old subject follow them to
// the new ones. A value between the two, as a limited pan gives, keeps its
// place between the new ones. Other values were set by hand and stay.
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
    const span = fromSubject[axis] - from.crop[axis];
    const share = span === 0 ? -1 : (value - from.crop[axis]) / span;
    if (share > 0 && share < 1) {
      return to.crop[axis] + share * (toSubject[axis] - to.crop[axis]);
    }
    return value;
  };
  const moveFrame = (frame: MotionFrame): MotionFrame => ({
    ...frame,
    offsetX: move(frame.offsetX, "offsetX"),
    offsetY: move(frame.offsetY, "offsetY"),
  });
  return { end: moveFrame(motion.end), start: moveFrame(motion.start) };
}

// The share of the frame area that a slot covers, as a length: a slot of a
// quarter of the frame is half as large.
export function slotSize(slotShare: number): number {
  return Math.min(1, Math.max(MIN_SLOT_SIZE, Math.sqrt(slotShare)));
}

export function subjectCenter(photo: Photo | undefined): {
  x: number;
  y: number;
} {
  if (photo?.subject) return photo.subject;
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

function clampMagnitude(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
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

function viewCenter(view: {
  height: number;
  width: number;
  x: number;
  y: number;
}) {
  return { x: view.x + view.width / 2, y: view.y + view.height / 2 };
}
