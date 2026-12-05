import type {
  FaceBox,
  MotionFrame,
  ObjectFit,
  Photo,
  SlotCropConfig,
  SlotMotion,
} from "@/types";

import { clampOffset } from "./cropUtils";
import { viewportRect } from "./framing";

// Share of the viewport, on its tighter axis, that one face fills at the
// close framing.
const FACE_SHARE = 0.4;
// Share of the viewport that a group of faces fills at the close framing.
const GROUP_SHARE = 0.75;
const MIN_FACE_SCALE = 1.1;
// More zoom than this shows the pixels of a phone photo in a 4K export.
const MAX_FACE_SCALE = 1.8;
const NO_FACE_SCALE = 1.12;
// Faces that fit together in this share of the viewport at the pan zoom are
// one group, which reads better as one push-in than as a short pan.
const GROUP_FITS_SHARE = 0.9;

interface Point {
  x: number;
  y: number;
}

// Pans from one face to the face farthest from it when the faces are apart,
// and otherwise pushes in on the faces. Odd variants run backwards, so that
// neighbouring photos move in opposite directions.
export function faceMotion(
  crop: SlotCropConfig,
  photo: Photo | undefined,
  slotAspect: number,
  variant: number
): SlotMotion {
  const wide: MotionFrame = {
    offsetX: crop.offsetX,
    offsetY: crop.offsetY,
    scale: 1,
  };
  const faces = photo?.faces ?? [];
  const fit = crop.objectFit;
  const forward = variant % 2 === 0;
  const ordered = (motion: SlotMotion): SlotMotion =>
    forward ? motion : { end: motion.start, start: motion.end };

  if (!photo || faces.length === 0) {
    const center = photo?.faceCenter;
    const close = center
      ? framingAround(photo, slotAspect, center, NO_FACE_SCALE, fit)
      : { ...wide, scale: NO_FACE_SCALE };
    return ordered({ end: close, start: wide });
  }

  const pan = panBetweenFaces(photo, faces, slotAspect, fit);
  if (pan) return ordered(pan);

  const group = boundingBox(faces);
  const scale = scaleToFit(photo, slotAspect, group, GROUP_SHARE, fit);
  const close = framingAround(photo, slotAspect, centerOf(group), scale, fit);
  return ordered({ end: close, start: wide });
}

// The offset that centers the point in a viewport of the given scale, as far
// as the image edges allow.
export function framingAround(
  photo: Pick<Photo, "height" | "width">,
  slotAspect: number,
  point: Point,
  scale: number,
  fit: ObjectFit = "cover"
): MotionFrame {
  const viewport = viewportRect(fit, { offsetX: 0, offsetY: 0, scale }, photo, {
    height: 1,
    width: slotAspect,
  });
  const offsetOnAxis = (center: number, length: number, image: number) => {
    const free = image - length;
    if (free <= 0) return 0;
    return clampOffset((2 * (center * image - length / 2)) / free - 1);
  };
  return {
    offsetX: offsetOnAxis(point.x, viewport.width, photo.width),
    offsetY: offsetOnAxis(point.y, viewport.height, photo.height),
    scale,
  };
}

function boundingBox(faces: FaceBox[]): FaceBox {
  const left = Math.min(...faces.map((face) => face.x));
  const top = Math.min(...faces.map((face) => face.y));
  const right = Math.max(...faces.map((face) => face.x + face.width));
  const bottom = Math.max(...faces.map((face) => face.y + face.height));
  return { height: bottom - top, width: right - left, x: left, y: top };
}

function centerOf(box: FaceBox): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function panBetweenFaces(
  photo: Photo,
  faces: FaceBox[],
  slotAspect: number,
  fit: ObjectFit
): null | SlotMotion {
  if (faces.length < 2) return null;
  const centers = faces.map(centerOf);
  const spreadX =
    Math.max(...centers.map((c) => c.x)) - Math.min(...centers.map((c) => c.x));
  const spreadY =
    Math.max(...centers.map((c) => c.y)) - Math.min(...centers.map((c) => c.y));
  const axis = spreadX >= spreadY ? "x" : "y";
  const sorted = [...faces].sort(
    (a, b) => centerOf(a)[axis] - centerOf(b)[axis]
  );
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const scale = Math.min(
    scaleToFit(photo, slotAspect, first, FACE_SHARE, fit),
    scaleToFit(photo, slotAspect, last, FACE_SHARE, fit)
  );
  const view = viewportRect(fit, { offsetX: 0, offsetY: 0, scale }, photo, {
    height: 1,
    width: slotAspect,
  });
  const group = boundingBox(faces);
  const groupFits =
    group.width * photo.width <= GROUP_FITS_SHARE * view.width &&
    group.height * photo.height <= GROUP_FITS_SHARE * view.height;
  if (groupFits) return null;
  return {
    end: framingAround(photo, slotAspect, centerOf(last), scale, fit),
    start: framingAround(photo, slotAspect, centerOf(first), scale, fit),
  };
}

// The zoom at which the box fills the given share of the viewport on its
// tighter axis, within the limits for face motion.
function scaleToFit(
  photo: Photo,
  slotAspect: number,
  box: FaceBox,
  share: number,
  fit: ObjectFit
): number {
  const base = viewportRect(fit, { offsetX: 0, offsetY: 0, scale: 1 }, photo, {
    height: 1,
    width: slotAspect,
  });
  const fitHeight = (share * base.height) / (box.height * photo.height);
  const fitWidth = (share * base.width) / (box.width * photo.width);
  const scale = Math.min(fitHeight, fitWidth);
  return Math.min(MAX_FACE_SCALE, Math.max(MIN_FACE_SCALE, scale));
}
