import type { VideoInfo } from "@/types";

import {
  type CaptureMetadata,
  captureMetadataFromTags,
} from "./captureMetadata";
import { isHeifFile } from "./heifImage";

const VIDEO_EXTENSIONS = /\.(m4v|mkv|mov|mp4|webm)$/i;

export interface ProbedVideo {
  capture: CaptureMetadata;
  firstFrame: HTMLCanvasElement | OffscreenCanvas;
  height: number;
  info: VideoInfo;
  width: number;
}

export function isMediaFile(file: File): boolean {
  return (
    file.type.startsWith("image/") || isHeifFile(file) || isVideoFile(file)
  );
}

export function isVideoFile(file: File): boolean {
  return file.type.startsWith("video/") || VIDEO_EXTENSIONS.test(file.name);
}

export async function probeVideo(file: File): Promise<ProbedVideo> {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } =
    await import("mediabunny");
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error(`${file.name} has no video track`);
    if (!(await track.canDecode())) {
      throw new Error(
        `${file.name} uses a video codec this browser can't play`
      );
    }
    const audioTrack = await input.getPrimaryAudioTrack();
    const hasAudio = audioTrack !== null && (await audioTrack.canDecode());
    const startTime = await track.getFirstTimestamp();
    const endTime = await track.computeDuration();
    const { averagePacketRate } = await track.computePacketStats(100);
    const firstFrame = await new CanvasSink(track).getCanvas(startTime);
    if (!firstFrame) throw new Error(`${file.name} has no readable frames`);
    const capture = await input
      .getMetadataTags()
      .then(captureMetadataFromTags)
      .catch(() => ({}));

    return {
      capture,
      firstFrame: firstFrame.canvas,
      height: await track.getDisplayHeight(),
      info: {
        audioChannels: hasAudio ? await audioTrack.getNumberOfChannels() : 0,
        audioSampleRate: hasAudio ? await audioTrack.getSampleRate() : 0,
        duration: endTime - startTime,
        frameRate: averagePacketRate,
        hasAudio,
        startTime,
      },
      width: await track.getDisplayWidth(),
    };
  } finally {
    input.dispose();
  }
}
