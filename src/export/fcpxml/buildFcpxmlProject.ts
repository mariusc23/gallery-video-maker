import type { CollageLayout, Photo, Slide } from "@/types";

import { DEFAULT_SLOT_CROP } from "@/types";
import {
  calculateContainDestRect,
  calculateCropSourceRect,
} from "@/utils/cropUtils";

const BASE_FPS = 30;

export const CROSS_DISSOLVE_UID = "FxPlug:4731E73A-8DAC-4113-9A30-AE85B1761265";

export interface BuildFcpxmlInput {
  fps: number;
  height: number;
  layouts: CollageLayout[];
  name: string;
  photos: Record<string, Photo>;
  slides: Slide[];
  width: number;
}

export interface FcpxmlMediaFile {
  crop: null | PixelRect;
  fileName: string;
  height: number;
  photoId: string;
  width: number;
}

export interface FcpxmlProject {
  mediaFiles: FcpxmlMediaFile[];
  xml: string;
}

export interface PixelRect {
  height: number;
  width: number;
  x: number;
  y: number;
}

interface PlacedMedia {
  dest: PixelRect;
  media: FcpxmlMediaFile;
}

interface SlideTiming {
  clipDuration: number;
  clipOffset: number;
  headHandle: number;
  tailHandle: number;
}

export function buildFcpxmlProject(input: BuildFcpxmlInput): FcpxmlProject {
  const { fps, height, layouts, name, photos, slides, width } = input;
  const mediaRegistry = createMediaRegistry(photos);

  const slidePlacements = slides.map((slide): PlacedMedia[] => {
    const layout = layouts.find((l) => l.id === slide.layoutId);
    if (!layout) return [];
    return orderSlotsByZIndex(layout).flatMap(
      ({ index, slot }): PlacedMedia[] => {
        const photo = photos[slide.photoIds[index]];
        if (!photo) return [];
        const slotRect: PixelRect = {
          height: (slot.height / 100) * height,
          width: (slot.width / 100) * width,
          x: (slot.x / 100) * width,
          y: (slot.y / 100) * height,
        };
        const crop = slide.slotCrops?.[index] ?? DEFAULT_SLOT_CROP;
        const source = calculateCropSourceRect(
          crop,
          photo.width,
          photo.height,
          slotRect.width,
          slotRect.height
        );
        const dest =
          crop.objectFit === "contain"
            ? containDestRect(photo, slotRect)
            : slotRect;
        return [
          {
            dest,
            media: mediaRegistry.get(photo, {
              height: source.sourceH,
              width: source.sourceW,
              x: source.sourceX,
              y: source.sourceY,
            }),
          },
        ];
      }
    );
  });

  const transitionFrames = computeTransitionFrames(slides, fps);
  const timings = computeSlideTimings(slides, transitionFrames, fps);
  const totalFrames = slides.reduce(
    (sum, slide) => sum + toTargetFrames(slide.duration, fps),
    0
  );
  const hasTransitions = transitionFrames.some((frames) => frames > 0);
  const t = (frames: number) => formatTime(frames, fps);

  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push("<!DOCTYPE fcpxml>");
  lines.push('<fcpxml version="1.10">');
  lines.push("  <import-options>");
  lines.push('    <option key="copy assets" value="1"/>');
  lines.push("  </import-options>");
  lines.push("  <resources>");
  lines.push(
    `    <format ${attrs({
      frameDuration: t(1),
      height,
      id: "r1",
      name: projectFormatName(width, height, fps),
      width,
    })}/>`
  );

  const mediaFiles = mediaRegistry.files();
  mediaFiles.forEach((media, index) => {
    lines.push(
      `    <format ${attrs({
        height: media.height,
        id: `f${index + 1}`,
        name: "FFVideoFormatRateUndefined",
        width: media.width,
      })}/>`
    );
    lines.push(
      `    <asset ${attrs({
        duration: "0s",
        format: `f${index + 1}`,
        hasVideo: 1,
        id: assetId(media, mediaFiles),
        name: stripExtension(media.fileName),
        start: "0s",
        videoSources: 1,
      })}>`
    );
    lines.push(
      `      <media-rep ${attrs({
        kind: "original-media",
        src: `./Media/${encodeURIComponent(media.fileName)}`,
      })}/>`
    );
    lines.push("    </asset>");
  });

  if (hasTransitions) {
    lines.push(
      `    <effect ${attrs({ id: "fx1", name: "Cross Dissolve", uid: CROSS_DISSOLVE_UID })}/>`
    );
  }

  slides.forEach((_, slideIndex) => {
    const timing = timings[slideIndex];
    const length = timing.headHandle + timing.clipDuration + timing.tailHandle;
    lines.push(
      `    <media ${attrs({ id: `m${slideIndex + 1}`, name: slideName(slideIndex) })}>`
    );
    lines.push(
      `      <sequence ${attrs({ duration: t(length), format: "r1", tcFormat: "NDF", tcStart: "0s" })}>`
    );
    lines.push("        <spine>");
    lines.push(
      `          <gap ${attrs({ duration: t(length), name: "Background", offset: "0s", start: "0s" })}>`
    );
    slidePlacements[slideIndex].forEach(({ dest, media }, lane) => {
      lines.push(
        `            <video ${attrs({
          duration: t(length),
          lane: lane + 1,
          name: stripExtension(media.fileName),
          offset: "0s",
          ref: assetId(media, mediaFiles),
        })}>`
      );
      lines.push(
        `              <adjust-transform ${attrs(transformFor(media, dest, width, height))}/>`
      );
      lines.push("            </video>");
    });
    lines.push("          </gap>");
    lines.push("        </spine>");
    lines.push("      </sequence>");
    lines.push("    </media>");
  });

  lines.push("  </resources>");
  lines.push(`  <event ${attrs({ name })}>`);
  lines.push(`    <project ${attrs({ name })}>`);
  lines.push(
    `      <sequence ${attrs({
      audioLayout: "stereo",
      audioRate: "48k",
      duration: t(totalFrames),
      format: "r1",
      tcFormat: "NDF",
      tcStart: "0s",
    })}>`
  );
  lines.push("        <spine>");
  slides.forEach((_, slideIndex) => {
    const timing = timings[slideIndex];
    const incoming = slideIndex > 0 ? transitionFrames[slideIndex - 1] : 0;
    if (incoming > 0) {
      const editPoint = timing.clipOffset;
      lines.push(
        `          <transition ${attrs({
          duration: t(incoming),
          name: "Cross Dissolve",
          offset: t(editPoint - timing.headHandle),
        })}>`
      );
      lines.push(
        `            <filter-video ${attrs({ name: "Cross Dissolve", ref: "fx1" })}/>`
      );
      lines.push("          </transition>");
    }
    lines.push(
      `          <ref-clip ${attrs({
        duration: t(timing.clipDuration),
        name: slideName(slideIndex),
        offset: t(timing.clipOffset),
        ref: `m${slideIndex + 1}`,
        srcEnable: "video",
        start: t(timing.headHandle),
      })}/>`
    );
  });
  lines.push("        </spine>");
  lines.push("      </sequence>");
  lines.push("    </project>");
  lines.push("  </event>");
  lines.push("</fcpxml>");

  return { mediaFiles, xml: lines.join("\n") + "\n" };
}

function assetId(media: FcpxmlMediaFile, all: FcpxmlMediaFile[]): string {
  return `a${all.indexOf(media) + 1}`;
}

function attrs(values: Record<string, number | string>): string {
  return Object.entries(values)
    .map(([key, value]) => `${key}="${escapeXml(String(value))}"`)
    .join(" ");
}

function computeSlideTimings(
  slides: Slide[],
  transitionFrames: number[],
  fps: number
): SlideTiming[] {
  let slideStart = 0;
  return slides.map((slide, index) => {
    const frames = toTargetFrames(slide.duration, fps);
    const incoming = index > 0 ? transitionFrames[index - 1] : 0;
    const outgoing = transitionFrames[index];
    const incomingTail = incoming - Math.floor(incoming / 2);
    const outgoingTail = outgoing - Math.floor(outgoing / 2);
    const clipOffset = slideStart - incomingTail;
    const clipEnd = slideStart + frames - outgoingTail;
    slideStart += frames;
    return {
      clipDuration: clipEnd - clipOffset,
      clipOffset,
      headHandle: Math.floor(incoming / 2),
      tailHandle: outgoingTail,
    };
  });
}

function computeTransitionFrames(slides: Slide[], fps: number): number[] {
  return slides.map((slide, index) => {
    const next = slides[index + 1];
    if (!next || slide.transition.type === "none") return 0;
    const frames = Math.ceil(slide.transition.duration * (fps / BASE_FPS));
    return Math.max(
      0,
      Math.min(
        frames,
        toTargetFrames(slide.duration, fps),
        toTargetFrames(next.duration, fps)
      )
    );
  });
}

function containDestRect(photo: Photo, slotRect: PixelRect): PixelRect {
  const { destH, destW, destX, destY } = calculateContainDestRect(
    photo.width,
    photo.height,
    slotRect.width,
    slotRect.height
  );
  return {
    height: destH,
    width: destW,
    x: slotRect.x + destX,
    y: slotRect.y + destY,
  };
}

function createMediaRegistry(photos: Record<string, Photo>) {
  const byKey = new Map<string, FcpxmlMediaFile>();
  const usedNames = new Set<string>();
  const photoOrder = Object.keys(photos);

  return {
    files: () => [...byKey.values()],
    get(photo: Photo, source: PixelRect): FcpxmlMediaFile {
      const rounded = roundRect(source);
      const isFullImage =
        rounded.x === 0 &&
        rounded.y === 0 &&
        Math.abs(rounded.width - photo.width) <= 1 &&
        Math.abs(rounded.height - photo.height) <= 1;
      const crop = isFullImage ? null : rounded;
      const key = crop
        ? `${photo.id}:${crop.x},${crop.y},${crop.width},${crop.height}`
        : photo.id;
      const existing = byKey.get(key);
      if (existing) return existing;

      const base = sanitizeFileName(
        stripExtension(photo.file?.name ?? "") ||
          `photo-${photoOrder.indexOf(photo.id) + 1}`
      );
      const extension = crop ? ".jpg" : originalExtension(photo);
      const fileName = uniqueName(
        crop ? `${base}-crop` : base,
        extension,
        usedNames
      );
      const media: FcpxmlMediaFile = {
        crop,
        fileName,
        height: crop ? crop.height : photo.height,
        photoId: photo.id,
        width: crop ? crop.width : photo.width,
      };
      byKey.set(key, media);
      return media;
    },
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 10_000) / 10_000;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function formatTime(frames: number, fps: number): string {
  if (frames === 0) return "0s";
  return `${frames * 100}/${fps * 100}s`;
}

function orderSlotsByZIndex(layout: CollageLayout) {
  return layout.slots
    .map((slot, index) => ({ index, slot }))
    .sort((a, b) => (a.slot.zIndex ?? 0) - (b.slot.zIndex ?? 0));
}

function originalExtension(photo: Photo): string {
  const match = /\.[A-Za-z0-9]+$/.exec(photo.file?.name ?? "");
  if (match) return match[0].toLowerCase();
  const byMime: Record<string, string> = {
    "image/gif": ".gif",
    "image/png": ".png",
    "image/webp": ".webp",
  };
  return byMime[photo.file?.type ?? ""] ?? ".jpg";
}

function projectFormatName(width: number, height: number, fps: number) {
  const size = width === 3840 ? "3840x2160p" : `${height}p`;
  return `FFVideoFormat${size}${fps}`;
}

function roundRect(rect: PixelRect): PixelRect {
  const x = Math.max(0, Math.round(rect.x));
  const y = Math.max(0, Math.round(rect.y));
  return {
    height: Math.max(1, Math.round(rect.height)),
    width: Math.max(1, Math.round(rect.width)),
    x,
    y,
  };
}

function sanitizeFileName(name: string): string {
  return (
    name.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") || "photo"
  );
}

function slideName(index: number): string {
  return `Slide ${index + 1}`;
}

function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "");
}

function toTargetFrames(baseFrames: number, fps: number): number {
  return Math.ceil(baseFrames * (fps / BASE_FPS));
}

// Final Cut fits each still inside the project frame before the transform, and
// position is a percentage of frame height measured from the centre, y up.
function transformFor(
  media: FcpxmlMediaFile,
  dest: PixelRect,
  frameWidth: number,
  frameHeight: number
): { position: string; scale: string } {
  const mediaAspect = media.width / media.height;
  const fitWidth =
    mediaAspect > frameWidth / frameHeight
      ? frameWidth
      : frameHeight * mediaAspect;
  const fitHeight = fitWidth / mediaAspect;
  const centerX = dest.x + dest.width / 2 - frameWidth / 2;
  const centerY = frameHeight / 2 - (dest.y + dest.height / 2);
  return {
    position: `${formatNumber((centerX / frameHeight) * 100)} ${formatNumber((centerY / frameHeight) * 100)}`,
    scale: `${formatNumber(dest.width / fitWidth)} ${formatNumber(dest.height / fitHeight)}`,
  };
}

function uniqueName(base: string, extension: string, used: Set<string>) {
  let candidate = `${base}${extension}`;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) {
    candidate = `${base}-${n}${extension}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}
