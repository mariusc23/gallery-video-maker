import type {
  AudioTrack,
  CaptionStyle,
  CollageLayout,
  Photo,
  ProjectSettings,
  Slide,
  SlotCropConfig,
} from "@/types";
import type { MeasureText } from "@/utils/captionLayout";
import type { SlotBox } from "@/utils/slotBoxes";

import { beatPulseScale } from "@/audio/beatPulse";
import {
  DUCK_GAIN,
  DUCK_RAMP_SECONDS,
  fadeOutSeconds,
  type MusicSpan,
  musicSpan,
  segmentRanges,
  type TimeRange,
} from "@/audio/musicEnvelope";
import { captionEmphasis } from "@/data/layouts";
import { DEFAULT_PROJECT_SETTINGS, DEFAULT_SLOT_CROP } from "@/types";
import {
  BASE_FPS,
  clipFrameCount,
  clipPlayFrames,
  type ClipRange,
  clipRange,
  clipSecondsAt,
  isVideo,
} from "@/utils/clipTiming";
import { needsBackdrop } from "@/utils/drawBackdrop";
import { drawRects, imagePlacement, slotViewport } from "@/utils/framing";
import { slotBoxes } from "@/utils/slotBoxes";

import { collectAudioSegments } from "../exportTimeline";
import { finalCutExtension } from "./finalCutMedia";
import {
  backgroundFill,
  BASIC_TITLE_UID,
  type FinalCutTitle,
  finalCutTitle,
} from "./finalCutTitles";

export const CROSS_DISSOLVE_UID = "FxPlug:4731E73A-8DAC-4113-9A30-AE85B1761265";

// Final Cut rejects a custom-size sequence format that has no name and no color space.
const SDR_COLOR_SPACE = "1-1-1 (Rec. 709)";
const SILENT_DB = -96;

// Final Cut moves between keyframes in straight lines, so the motion curve is
// sampled this often, in output frames.
const MOTION_KEYFRAME_STEP = 6;
// Seconds from each beat at which the pulse is sampled, so that straight
// lines between the keyframes follow the quick rise and the slow fall. The
// sample before the beat rounds down to a frame before the rise starts.
const PULSE_SAMPLE_OFFSETS = [-0.04, 0, 0.06, 0.15, 0.36];
const NO_FILL_COLOR = "#000000";

export interface BuildFcpxmlInput {
  backgroundColor?: string;
  beatPulse?: { beats: number[]; strength: number };
  captionStyle?: CaptionStyle;
  fps: number;
  height: number;
  layouts: CollageLayout[];
  look?: FcpxmlLook;
  measureText?: MeasureText;
  music?: FcpxmlMusic[];
  name: string;
  photos: Record<string, Photo>;
  slides: Slide[];
  width: number;
}

export type FcpxmlLook = Pick<
  ProjectSettings,
  "backdrop" | "collageGap" | "cornerRadius"
>;

export interface FcpxmlMediaFile {
  backdrop: boolean; // blurred cover of the photo, at width × height
  crop: null | PixelRect;
  fileName: string;
  fill: null | string; // solid color image, no source photo
  frameTime: null | number;
  height: number;
  holes: null | SlotBox[]; // the fill color everywhere outside these boxes
  kind: "image" | "video";
  photoId: string;
  width: number;
}

export interface FcpxmlMusic {
  audioChannels: number;
  audioRate: number;
  extension: string;
  track: AudioTrack;
}

export interface FcpxmlProject {
  mediaFiles: FcpxmlMediaFile[];
  musicFiles: { fileName: string; trackId: string }[];
  xml: string;
}

export interface PixelRect {
  height: number;
  width: number;
  x: number;
  y: number;
}

interface AnimatedStillPlacement {
  crop: SlotCropConfig;
  id: string;
  media: FcpxmlMediaFile;
  photo: Size;
  slot: PixelRect;
  slotFormat: string;
  slotSize: Size;
  type: "animated";
}

interface ClipPlacement {
  audible: boolean;
  clip: FcpxmlMediaFile;
  crop: SlotCropConfig;
  firstFrame: FcpxmlMediaFile | null;
  id: string;
  lastFrame: FcpxmlMediaFile | null;
  photo: Size;
  playFrames: number;
  slot: PixelRect;
  slotFormat: string;
  slotSize: Size;
  source: ClipRange;
  sourceFrames: number;
  type: "clip";
}

interface MotionSample {
  frame: number;
  time: string;
}

interface MusicClip {
  duration: number;
  fileName: string;
  id: string;
  music: FcpxmlMusic;
  offset: number;
  span: MusicSpan;
  start: number;
}

type Placement = AnimatedStillPlacement | ClipPlacement | StillPlacement;

interface Size {
  height: number;
  width: number;
}

interface SlideTiming {
  clipDuration: number;
  clipOffset: number;
  headHandle: number;
  tailHandle: number;
}

interface SlotMotionContext {
  crop: SlotCropConfig;
  photo: Size;
  slideFrames: number;
  slotSize: Size;
}

interface StillPlacement {
  dest: PixelRect;
  media: FcpxmlMediaFile;
  type: "still";
}

export function buildFcpxmlProject(input: BuildFcpxmlInput): FcpxmlProject {
  const { fps, height, layouts, name, photos, slides, width } = input;
  const look: FcpxmlLook = {
    backdrop: input.look?.backdrop ?? DEFAULT_PROJECT_SETTINGS.backdrop,
    collageGap: input.look?.collageGap ?? 0,
    cornerRadius: input.look?.cornerRadius ?? 0,
  };
  const mediaRegistry = createMediaRegistry(photos);
  const captionStyle = {
    ...DEFAULT_PROJECT_SETTINGS.captionStyle,
    ...input.captionStyle,
  };
  const slideFills = slides.map((slide) => {
    const color = backgroundFill(
      slide.backgroundColor ?? input.backgroundColor
    );
    return color ? mediaRegistry.getFill(color, width, height) : null;
  });
  const slideTitles = slides.map((slide, slideIndex): FinalCutTitle | null =>
    slide.caption
      ? finalCutTitle(
          slide.caption,
          captionStyle,
          { height, width },
          captionEmphasis(slide),
          `ts${slideIndex + 1}`,
          input.measureText
        )
      : null
  );

  const slideFrames = slides.map((slide) =>
    toTargetFrames(slide.duration, fps)
  );
  const slotFormats: { height: number; id: string; width: number }[] = [];
  const transitionFrames = computeTransitionFrames(slides, fps);

  const placeSlot = (
    photo: Photo,
    slotRect: PixelRect,
    crop: SlotCropConfig,
    slideIndex: number,
    index: number
  ): null | Placement => {
    const addSlotFormat = () => {
      const slotFormat = {
        height: Math.max(1, Math.round(slotRect.height)),
        id: `s${slotFormats.length + 1}`,
        width: Math.max(1, Math.round(slotRect.width)),
      };
      slotFormats.push(slotFormat);
      return slotFormat;
    };

    if (isVideo(photo)) {
      const range = clipRange(photo, crop);
      const playFrames = Math.min(
        slideFrames[slideIndex],
        clipPlayFrames(range, fps)
      );
      const slotFormat = addSlotFormat();
      const frameAt = (frame: number) =>
        photo.video.startTime + clipSecondsAt(range, frame, fps);
      return {
        audible: photo.video.hasAudio && !crop.muted,
        clip: mediaRegistry.getVideo(photo),
        crop,
        firstFrame:
          slideIndex > 0 && transitionFrames[slideIndex - 1] > 0
            ? mediaRegistry.getFrame(photo, frameAt(0), "start")
            : null,
        id: `m${slideIndex + 1}-${index + 1}`,
        lastFrame:
          playFrames < slideFrames[slideIndex]
            ? mediaRegistry.getFrame(photo, frameAt(playFrames - 1), "end")
            : null,
        photo,
        playFrames,
        slot: slotRect,
        slotFormat: slotFormat.id,
        slotSize: {
          height: slotFormat.height,
          width: slotFormat.width,
        },
        source: range,
        sourceFrames: clipFrameCount(photo),
        type: "clip",
      };
    }

    if (crop.motion) {
      const slotFormat = addSlotFormat();
      return {
        crop,
        id: `m${slideIndex + 1}-${index + 1}`,
        media: mediaRegistry.getImage(photo, {
          height: photo.height,
          width: photo.width,
          x: 0,
          y: 0,
        }),
        photo,
        slot: slotRect,
        slotFormat: slotFormat.id,
        slotSize: {
          height: slotFormat.height,
          width: slotFormat.width,
        },
        type: "animated",
      };
    }

    const rects = drawRects(
      slotViewport(crop, 0, photo, slotRect),
      photo,
      slotRect
    );
    if (!rects) return null;
    return {
      dest: rects.dest,
      media: mediaRegistry.getImage(photo, rects.source),
      type: "still",
    };
  };

  const slidePlacements = slides.map((slide, slideIndex): Placement[] => {
    const layout = layouts.find((l) => l.id === slide.layoutId);
    if (!layout) return [];
    const boxes = slotBoxes(layout, { height, width }, look);
    return orderSlotsByZIndex(layout).flatMap(({ index }): Placement[] => {
      const photo = photos[slide.photoIds[index]];
      if (!photo) return [];
      const slotRect = boxes[index].rect;
      const crop = slide.slotCrops?.[index] ?? DEFAULT_SLOT_CROP;
      const backdrop: Placement[] =
        slide.blurred || needsBackdrop(look.backdrop, crop)
          ? [
              {
                dest: slotRect,
                media: mediaRegistry.getBackdrop(photo, slotRect),
                type: "still",
              },
            ]
          : [];
      if (slide.blurred) return backdrop;
      const placement = placeSlot(photo, slotRect, crop, slideIndex, index);
      return [...backdrop, ...(placement ? [placement] : [])];
    });
  });
  const slideOverlays = slides.map((slide) => {
    if (look.cornerRadius <= 0) return null;
    const layout = layouts.find((l) => l.id === slide.layoutId);
    if (!layout || layout.slots.length === 0) return null;
    const color =
      backgroundFill(slide.backgroundColor ?? input.backgroundColor) ??
      NO_FILL_COLOR;
    return mediaRegistry.getOverlay(
      color,
      layout.id,
      slotBoxes(layout, { height, width }, look),
      { height, width }
    );
  });

  const timings = computeSlideTimings(slides, transitionFrames, fps);
  const totalFrames = slideFrames.reduce((sum, frames) => sum + frames, 0);
  const hasTransitions = transitionFrames.some((frames) => frames > 0);
  const t = (frames: number) => formatTime(frames, fps);

  const musicClips = (input.music ?? []).flatMap(
    (music, index): MusicClip[] => {
      const span = musicSpan(music.track, totalFrames / fps);
      if (!span || slides.length === 0) return [];
      const offset = Math.round(span.start * fps);
      const duration = Math.round(span.end * fps) - offset;
      if (duration <= 0) return [];
      return [
        {
          duration,
          fileName: mediaRegistry.reserveName(
            sanitizeFileName(music.track.name),
            music.extension
          ),
          id: `am${index + 1}`,
          music,
          offset,
          span,
          start: Math.round(span.sourceStart * fps),
        },
      ];
    }
  );
  const clipSound = segmentRanges(collectAudioSegments(slides, photos, fps));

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
      ...projectFormatName(width, height, fps),
      width,
    })}/>`
  );

  const mediaFiles = mediaRegistry.files();
  mediaFiles.forEach((media, index) => {
    const photo = photos[media.photoId];
    const formatId = `f${index + 1}`;
    if (media.kind === "video" && isVideo(photo)) {
      lines.push(
        `    <format ${attrs({
          frameDuration: frameDurationFor(photo.video.frameRate),
          height: media.height,
          id: formatId,
          width: media.width,
        })}/>`
      );
      lines.push(
        `    <asset ${attrs({
          duration: formatSeconds(photo.video.duration),
          format: formatId,
          hasVideo: 1,
          id: assetId(media, mediaFiles),
          name: stripExtension(media.fileName),
          start: "0s",
          videoSources: 1,
          ...(photo.video.hasAudio
            ? {
                audioChannels: photo.video.audioChannels,
                audioRate: photo.video.audioSampleRate,
                audioSources: 1,
                hasAudio: 1,
              }
            : {}),
        })}>`
      );
    } else {
      lines.push(
        `    <format ${attrs({
          height: media.height,
          id: formatId,
          name: "FFVideoFormatRateUndefined",
          width: media.width,
        })}/>`
      );
      lines.push(
        `    <asset ${attrs({
          duration: "0s",
          format: formatId,
          hasVideo: 1,
          id: assetId(media, mediaFiles),
          name: stripExtension(media.fileName),
          start: "0s",
          videoSources: 1,
        })}>`
      );
    }
    lines.push(
      `      <media-rep ${attrs({
        kind: "original-media",
        src: `./Media/${encodeURIComponent(media.fileName)}`,
      })}/>`
    );
    lines.push("    </asset>");
  });
  musicClips.forEach(({ fileName, id, music }) => {
    lines.push(
      `    <asset ${attrs({
        audioChannels: music.audioChannels,
        audioRate: music.audioRate,
        audioSources: 1,
        duration: formatSeconds(music.track.duration),
        hasAudio: 1,
        id,
        name: stripExtension(fileName),
        start: "0s",
      })}>`
    );
    lines.push(
      `      <media-rep ${attrs({
        kind: "original-media",
        src: `./Media/${encodeURIComponent(fileName)}`,
      })}/>`
    );
    lines.push("    </asset>");
  });
  slotFormats.forEach((format) => {
    lines.push(
      `    <format ${attrs({
        colorSpace: SDR_COLOR_SPACE,
        frameDuration: t(1),
        height: format.height,
        id: format.id,
        width: format.width,
      })}/>`
    );
  });

  if (hasTransitions) {
    lines.push(
      `    <effect ${attrs({ id: "fx1", name: "Cross Dissolve", uid: CROSS_DISSOLVE_UID })}/>`
    );
  }
  if (slideTitles.some(Boolean)) {
    lines.push(
      `    <effect ${attrs({ id: "fx2", name: "Basic Title", uid: BASIC_TITLE_UID })}/>`
    );
  }

  slides.forEach((_, slideIndex) => {
    const timing = timings[slideIndex];
    const length = timing.headHandle + timing.clipDuration + timing.tailHandle;
    const incoming = length - slideFrames[slideIndex];
    for (const placement of slidePlacements[slideIndex]) {
      if (placement.type === "still") continue;
      const motion: SlotMotionContext = {
        crop: placement.crop,
        photo: placement.photo,
        slideFrames: slideFrames[slideIndex],
        slotSize: placement.slotSize,
      };
      const kind = placement.type === "clip" ? "clip" : "photo";
      lines.push(
        `    <media ${attrs({ id: placement.id, name: `${slideName(slideIndex)} ${kind}` })}>`
      );
      lines.push(
        `      <sequence ${attrs({ duration: t(length), format: placement.slotFormat, tcFormat: "NDF", tcStart: "0s" })}>`
      );
      lines.push("        <spine>");
      lines.push(
        `          <gap ${attrs({ duration: t(length), name: "Background", offset: "0s", start: "0s" })}>`
      );
      if (placement.type === "animated") {
        pushStill(
          lines,
          placement.media,
          mediaFiles,
          0,
          length,
          adjustTransformLines(placement.media, motion, [
            ...(incoming > 0 ? [{ frame: 0, time: "0s" }] : []),
            ...motionSamples(0, motion.slideFrames, (frame) =>
              t(incoming + frame)
            ),
          ]),
          t
        );
      } else {
        const tailStart = incoming + placement.playFrames;
        const clipRate = BASE_FPS * placement.source.speed;
        if (placement.firstFrame && incoming > 0) {
          pushStill(
            lines,
            placement.firstFrame,
            mediaFiles,
            0,
            incoming,
            adjustTransformLines(placement.firstFrame, motion, [
              { frame: 0, time: "0s" },
            ]),
            t
          );
        }
        lines.push(
          `            <asset-clip ${attrs({
            duration: t(placement.playFrames),
            lane: 1,
            name: stripExtension(placement.clip.fileName),
            offset: t(incoming),
            ref: assetId(placement.clip, mediaFiles),
            srcEnable: placement.audible ? "all" : "video",
            start: formatTime(placement.source.start, clipRate),
          })}>`
        );
        lines.push(...timeMapLines(placement.source, placement.sourceFrames));
        lines.push(
          ...adjustTransformLines(
            placement.clip,
            motion,
            motionSamples(0, placement.playFrames, (frame) =>
              formatTime(
                placement.source.start * fps + frame * clipRate,
                clipRate * fps
              )
            )
          )
        );
        lines.push("            </asset-clip>");
        if (placement.lastFrame && tailStart < length) {
          pushStill(
            lines,
            placement.lastFrame,
            mediaFiles,
            tailStart,
            length - tailStart,
            adjustTransformLines(
              placement.lastFrame,
              motion,
              motionSamples(placement.playFrames, motion.slideFrames, (frame) =>
                t(frame - placement.playFrames)
              )
            ),
            t
          );
        }
      }
      lines.push("          </gap>");
      lines.push("        </spine>");
      lines.push("      </sequence>");
      lines.push("    </media>");
    }
  });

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
    const fill = slideFills[slideIndex];
    const firstLane = fill ? 2 : 1;
    if (fill) {
      lines.push(
        `            <video ${attrs({
          duration: t(length),
          lane: 1,
          name: "Background",
          offset: "0s",
          ref: assetId(fill, mediaFiles),
        })}/>`
      );
    }
    slidePlacements[slideIndex].forEach((placement, index) => {
      const lane = firstLane + index;
      if (placement.type !== "still") {
        lines.push(
          `            <ref-clip ${attrs({
            duration: t(length),
            lane,
            name: `${slideName(slideIndex)} ${placement.type === "clip" ? "clip" : "photo"}`,
            offset: "0s",
            ref: placement.id,
            srcEnable:
              placement.type === "clip" && placement.audible ? "all" : "video",
          })}>`
        );
        lines.push(
          `              <adjust-transform ${attrs(transformFor(placement.slotSize, placement.slot, { height, width }))}/>`
        );
        lines.push("            </ref-clip>");
        return;
      }
      const { dest, media } = placement;
      lines.push(
        `            <video ${attrs({
          duration: t(length),
          lane,
          name: stripExtension(media.fileName),
          offset: "0s",
          ref: assetId(media, mediaFiles),
        })}>`
      );
      lines.push(
        `              <adjust-transform ${attrs(transformFor(media, dest, { height, width }))}/>`
      );
      lines.push("            </video>");
    });
    const overlay = slideOverlays[slideIndex];
    const overlayLanes = overlay ? 1 : 0;
    if (overlay) {
      lines.push(
        `            <video ${attrs({
          duration: t(length),
          lane: firstLane + slidePlacements[slideIndex].length,
          name: "Rounded corners",
          offset: "0s",
          ref: assetId(overlay, mediaFiles),
        })}/>`
      );
    }
    const title = slideTitles[slideIndex];
    if (title) {
      pushTitle(
        lines,
        title,
        firstLane + slidePlacements[slideIndex].length + overlayLanes,
        t(length),
        `${slideName(slideIndex)} caption`
      );
    }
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
    const connected = slideIndex === 0 ? musicClips : [];
    const children = pulseTransformLines(
      input.beatPulse,
      timing.clipOffset - timing.headHandle,
      timing.headHandle + timing.clipDuration + timing.tailHandle,
      fps
    );
    for (const clip of connected) {
      pushMusicClip(children, clip, {
        clipSound,
        fps,
        parentStart: timing.headHandle - timing.clipOffset,
        videoDuration: totalFrames / fps,
      });
    }
    lines.push(
      `          <ref-clip ${attrs({
        duration: t(timing.clipDuration),
        name: slideName(slideIndex),
        offset: t(timing.clipOffset),
        ref: `m${slideIndex + 1}`,
        srcEnable: slidePlacements[slideIndex].some(
          (placement) => placement.type === "clip" && placement.audible
        )
          ? "all"
          : "video",
        start: t(timing.headHandle),
      })}${children.length > 0 ? "" : "/"}>`
    );
    if (children.length === 0) return;
    lines.push(...children);
    lines.push("          </ref-clip>");
  });
  lines.push("        </spine>");
  lines.push("      </sequence>");
  lines.push("    </project>");
  lines.push("  </event>");
  lines.push("</fcpxml>");

  return {
    mediaFiles,
    musicFiles: musicClips.map((clip) => ({
      fileName: clip.fileName,
      trackId: clip.music.track.id,
    })),
    xml: lines.join("\n") + "\n",
  };
}

function adjustTransformLines(
  media: Size,
  motion: SlotMotionContext,
  samples: MotionSample[]
): string[] {
  const values = samples.map(({ frame }) =>
    transformFor(media, slotPlacementAt(motion, frame), motion.slotSize)
  );
  const indent = "              ";
  const isStatic = values.every(
    (value) =>
      value.position === values[0].position && value.scale === values[0].scale
  );
  if (isStatic) return [`${indent}<adjust-transform ${attrs(values[0])}/>`];
  const param = (name: "position" | "scale") => [
    `${indent}  <param ${attrs({ name })}>`,
    `${indent}    <keyframeAnimation>`,
    ...samples.map(
      ({ time }, index) =>
        `${indent}      <keyframe ${attrs({ curve: "linear", time, value: values[index][name] })}/>`
    ),
    `${indent}    </keyframeAnimation>`,
    `${indent}  </param>`,
  ];
  return [
    `${indent}<adjust-transform ${attrs(values[0])}>`,
    ...param("position"),
    ...param("scale"),
    `${indent}</adjust-transform>`,
  ];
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

function createMediaRegistry(photos: Record<string, Photo>) {
  const byKey = new Map<string, FcpxmlMediaFile>();
  const usedNames = new Set<string>();
  const photoOrder = Object.keys(photos);
  const baseName = (photo: Photo) =>
    sanitizeFileName(
      stripExtension(photo.file?.name ?? "") ||
        `${photo.kind === "video" ? "clip" : "photo"}-${photoOrder.indexOf(photo.id) + 1}`
    );
  const register = (key: string, create: () => FcpxmlMediaFile) => {
    const existing = byKey.get(key);
    if (existing) return existing;
    const media = create();
    byKey.set(key, media);
    return media;
  };

  return {
    files: () => [...byKey.values()],
    getBackdrop(photo: Photo, size: Size): FcpxmlMediaFile {
      const width = Math.max(1, Math.round(size.width));
      const height = Math.max(1, Math.round(size.height));
      return register(`${photo.id}:backdrop:${width}x${height}`, () => ({
        backdrop: true,
        crop: null,
        fileName: uniqueName(`${baseName(photo)}-backdrop`, ".jpg", usedNames),
        fill: null,
        frameTime: null,
        height,
        holes: null,
        kind: "image",
        photoId: photo.id,
        width,
      }));
    },
    getFill(color: string, width: number, height: number): FcpxmlMediaFile {
      return register(`fill:${color}`, () => ({
        backdrop: false,
        crop: null,
        fileName: uniqueName(`background-${color.slice(1)}`, ".png", usedNames),
        fill: color,
        frameTime: null,
        height,
        holes: null,
        kind: "image",
        photoId: "",
        width,
      }));
    },
    getFrame(photo: Photo, time: number, label: string): FcpxmlMediaFile {
      return register(`${photo.id}@${time.toFixed(6)}`, () => ({
        backdrop: false,
        crop: null,
        fileName: uniqueName(`${baseName(photo)}-${label}`, ".jpg", usedNames),
        fill: null,
        frameTime: time,
        height: photo.height,
        holes: null,
        kind: "image",
        photoId: photo.id,
        width: photo.width,
      }));
    },
    getImage(photo: Photo, source: PixelRect): FcpxmlMediaFile {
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
      return register(key, () => ({
        backdrop: false,
        crop,
        fileName: uniqueName(
          crop ? `${baseName(photo)}-crop` : baseName(photo),
          crop ? ".jpg" : originalExtension(photo),
          usedNames
        ),
        fill: null,
        frameTime: null,
        height: crop ? crop.height : photo.height,
        holes: null,
        kind: "image",
        photoId: photo.id,
        width: crop ? crop.width : photo.width,
      }));
    },
    getOverlay(
      color: string,
      layoutId: string,
      holes: SlotBox[],
      frame: Size
    ): FcpxmlMediaFile {
      return register(`overlay:${color}:${layoutId}`, () => ({
        backdrop: false,
        crop: null,
        fileName: uniqueName(
          `corners-${sanitizeFileName(layoutId)}-${color.slice(1)}`,
          ".png",
          usedNames
        ),
        fill: color,
        frameTime: null,
        height: frame.height,
        holes,
        kind: "image",
        photoId: "",
        width: frame.width,
      }));
    },
    getVideo(photo: Photo): FcpxmlMediaFile {
      return register(`${photo.id}:video`, () => ({
        backdrop: false,
        crop: null,
        fileName: uniqueName(
          baseName(photo),
          finalCutExtension(originalExtension(photo)),
          usedNames
        ),
        fill: null,
        frameTime: null,
        height: photo.height,
        holes: null,
        kind: "video",
        photoId: photo.id,
        width: photo.width,
      }));
    },
    reserveName(base: string, extension: string): string {
      return uniqueName(base, extension, usedNames);
    },
  };
}

// Keyframes that lower the music around clip sound, as [time, ducked] pairs in
// timeline seconds. Ranges closer than two ramps merge so that keyframes
// stay in order.
function duckKeyframes(
  span: MusicSpan,
  ranges: TimeRange[]
): [number, boolean][] {
  const merged: TimeRange[] = [];
  for (const range of [...ranges].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && range.start - last.end <= 2 * DUCK_RAMP_SECONDS) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  const clamp = (time: number) =>
    Math.min(span.end, Math.max(span.start, time));
  return merged
    .filter(
      (range) =>
        range.end + DUCK_RAMP_SECONDS > span.start &&
        range.start - DUCK_RAMP_SECONDS < span.end
    )
    .flatMap((range): [number, boolean][] => {
      const rampIn = range.start - DUCK_RAMP_SECONDS;
      const rampOut = range.end + DUCK_RAMP_SECONDS;
      return [
        ...(rampIn > span.start ? [[rampIn, false] as [number, boolean]] : []),
        [clamp(range.start), true],
        [clamp(range.end), true],
        ...(rampOut < span.end ? [[rampOut, false] as [number, boolean]] : []),
      ];
    });
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatDecibels(gain: number): string {
  const decibels = gain > 0 ? 20 * Math.log10(gain) : SILENT_DB;
  return `${formatNumber(Math.max(SILENT_DB, decibels))}dB`;
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 10_000) / 10_000;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function formatSeconds(seconds: number): string {
  return formatTime(Math.round(seconds * 1000), 1000);
}

function formatTime(frames: number, fps: number): string {
  if (frames === 0) return "0s";
  return `${frames * 100}/${fps * 100}s`;
}

function frameDurationFor(frameRate: number): string {
  for (const nominal of [24, 30, 48, 60, 120]) {
    if (Math.abs(frameRate - (nominal * 1000) / 1001) < 0.01) {
      return `1001/${nominal * 1000}s`;
    }
  }
  const rounded = Math.max(1, Math.round(frameRate));
  return `100/${rounded * 100}s`;
}

function motionSamples(
  fromFrame: number,
  toFrame: number,
  timeAt: (frame: number) => string
): MotionSample[] {
  const frames: number[] = [];
  for (let frame = fromFrame; frame < toFrame; frame += MOTION_KEYFRAME_STEP) {
    frames.push(frame);
  }
  frames.push(toFrame);
  return frames.map((frame) => ({ frame, time: timeAt(frame) }));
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
    "video/quicktime": ".mov",
    "video/webm": ".webm",
  };
  return (
    byMime[photo.file?.type ?? ""] ?? (photo.kind === "video" ? ".mp4" : ".jpg")
  );
}

function projectFormatName(
  width: number,
  height: number,
  fps: number
): { colorSpace: string } | { name: string } {
  if (width * 9 !== height * 16) return { colorSpace: SDR_COLOR_SPACE };
  const size = width === 3840 ? "3840x2160p" : `${height}p`;
  return { name: `FFVideoFormat${size}${fps}` };
}

// Scale keyframes on a slide clip, in the clip's own time, for the frames of
// the project timeline from `firstFrame` on. Each slide clip carries the
// pulse for its whole length with handles, so dissolves zoom both slides.
function pulseTransformLines(
  pulse: BuildFcpxmlInput["beatPulse"],
  firstFrame: number,
  length: number,
  fps: number
): string[] {
  if (!pulse || pulse.strength <= 0 || pulse.beats.length === 0) return [];
  const lastFrame = firstFrame + length;
  const frames = new Set([firstFrame, lastFrame]);
  for (const beat of pulse.beats) {
    for (const offset of PULSE_SAMPLE_OFFSETS) {
      const seconds = (beat + offset) * fps;
      const frame = offset < 0 ? Math.floor(seconds) : Math.round(seconds);
      if (frame > firstFrame && frame < lastFrame) frames.add(frame);
    }
  }
  const samples = [...frames]
    .sort((a, b) => a - b)
    .map((frame) => ({
      frame,
      scale: beatPulseScale(frame / fps, pulse.beats, pulse.strength),
    }));
  const kept = samples.filter(
    ({ scale }, index) =>
      index === 0 ||
      index === samples.length - 1 ||
      scale !== samples[index - 1].scale ||
      scale !== samples[index + 1].scale
  );
  if (kept.every(({ scale }) => scale === 1)) return [];
  const indent = "            ";
  return [
    `${indent}<adjust-transform scale="1 1">`,
    `${indent}  <param name="scale">`,
    `${indent}    <keyframeAnimation>`,
    ...kept.map(({ frame, scale }) => {
      const value = `${formatNumber(scale)} ${formatNumber(scale)}`;
      const time = formatTime(frame - firstFrame, fps);
      return `${indent}      <keyframe ${attrs({ curve: "linear", time, value })}/>`;
    }),
    `${indent}    </keyframeAnimation>`,
    `${indent}  </param>`,
    `${indent}</adjust-transform>`,
  ];
}

function pushMusicClip(
  lines: string[],
  clip: MusicClip,
  context: {
    clipSound: TimeRange[];
    fps: number;
    parentStart: number;
    videoDuration: number;
  }
): void {
  const { fps } = context;
  const { track } = clip.music;
  const t = (frames: number) => formatTime(frames, fps);
  const volume = Math.min(1, Math.max(0, track.volume));
  const fadeIn = Math.round(
    Math.min(track.fadeIn, clip.span.end - clip.span.start) * fps
  );
  const fadeOut = Math.round(
    fadeOutSeconds(track, context.videoDuration) * fps
  );
  const keyframes = track.duckUnderClips
    ? duckKeyframes(clip.span, context.clipSound)
    : [];

  lines.push(
    `            <asset-clip ${attrs({
      audioRole: "music",
      duration: t(clip.duration),
      lane: -1,
      name: stripExtension(clip.fileName),
      offset: t(context.parentStart + clip.offset),
      ref: clip.id,
      start: t(clip.start),
    })}>`
  );
  const amount = formatDecibels(volume);
  if (fadeIn <= 0 && fadeOut <= 0 && keyframes.length === 0) {
    lines.push(`              <adjust-volume ${attrs({ amount })}/>`);
  } else {
    lines.push(`              <adjust-volume ${attrs({ amount })}>`);
    lines.push('                <param name="amount">');
    if (fadeIn > 0) {
      lines.push(
        `                  <fadeIn ${attrs({ duration: t(fadeIn) })}/>`
      );
    }
    if (fadeOut > 0) {
      lines.push(
        `                  <fadeOut ${attrs({ duration: t(fadeOut) })}/>`
      );
    }
    if (keyframes.length > 0) {
      lines.push("                  <keyframeAnimation>");
      for (const [time, ducked] of keyframes) {
        const frame = clip.start + Math.round((time - clip.span.start) * fps);
        lines.push(
          `                    <keyframe ${attrs({
            time: t(frame),
            value: formatDecibels(ducked ? volume * DUCK_GAIN : volume),
          })}/>`
        );
      }
      lines.push("                  </keyframeAnimation>");
    }
    lines.push("                </param>");
    lines.push("              </adjust-volume>");
  }
  lines.push("            </asset-clip>");
}

function pushStill(
  lines: string[],
  media: FcpxmlMediaFile,
  mediaFiles: FcpxmlMediaFile[],
  offset: number,
  duration: number,
  transform: string[],
  t: (frames: number) => string
): void {
  lines.push(
    `            <video ${attrs({
      duration: t(duration),
      lane: 1,
      name: stripExtension(media.fileName),
      offset: t(offset),
      ref: assetId(media, mediaFiles),
    })}>`
  );
  lines.push(...transform);
  lines.push("            </video>");
}

function pushTitle(
  lines: string[],
  title: FinalCutTitle,
  lane: number,
  duration: string,
  name: string
): void {
  lines.push(
    `            <title ${attrs({ duration, lane, name, offset: "0s", ref: "fx2" })}>`
  );
  lines.push("              <text>");
  for (const run of title.runs) {
    lines.push(
      `                <text-style ref="${run.styleId}">${escapeXml(run.text)}</text-style>`
    );
  }
  lines.push("              </text>");
  for (const style of title.styles) {
    lines.push(`              <text-style-def ${attrs({ id: style.id })}>`);
    lines.push(`                <text-style ${attrs(style.attrs)}/>`);
    lines.push("              </text-style-def>");
  }
  lines.push(
    `              <adjust-transform ${attrs({ position: title.position })}/>`
  );
  lines.push("            </title>");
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

function slotPlacementAt(
  { crop, photo, slideFrames, slotSize }: SlotMotionContext,
  frame: number
): PixelRect {
  const viewport = slotViewport(crop, frame / slideFrames, photo, slotSize);
  const placement = imagePlacement(viewport, photo);
  return {
    height: placement.height * slotSize.height,
    width: placement.width * slotSize.width,
    x: placement.x * slotSize.width,
    y: placement.y * slotSize.height,
  };
}

function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "");
}

// Final Cut gives a retimed clip a new local timeline: each timept maps a
// time on it to a time in the media. The start and the keyframes of the
// clip use the new timeline. The pitch follows the speed, as in the preview.
function timeMapLines(source: ClipRange, sourceFrames: number): string[] {
  if (source.speed === 1) return [];
  return [
    `              <timeMap ${attrs({ preservesPitch: 0 })}>`,
    `                <timept ${attrs({ interp: "linear", time: "0s", value: "0s" })}/>`,
    `                <timept ${attrs({
      interp: "linear",
      time: formatTime(sourceFrames, BASE_FPS * source.speed),
      value: formatTime(sourceFrames, BASE_FPS),
    })}/>`,
    "              </timeMap>",
  ];
}

function toTargetFrames(baseFrames: number, fps: number): number {
  return Math.ceil(baseFrames * (fps / BASE_FPS));
}

// Final Cut fits each still inside the project frame before the transform, and
// position is a percentage of frame height measured from the centre, y up.
function transformFor(
  media: Size,
  dest: PixelRect,
  frame: Size
): { position: string; scale: string } {
  const { height: frameHeight, width: frameWidth } = frame;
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
