import {
  type AudioCodec,
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  CanvasSource,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  Quality,
  StreamTarget,
  type VideoCodec,
  WebMOutputFormat,
} from "mediabunny";

import type { CollageLayout, Photo, Slide } from "@/types";

import { beatPulseScale, sortedTimelineBeats } from "@/audio/beatPulse";
import {
  clipPlayFrames,
  clipRange,
  clipSecondsAt,
  isVideo,
} from "@/utils/clipTiming";

import type { RenderSurface } from "./renderSurface";
import type { ExportOptions, ExportProgress } from "./types";

import {
  MIX_CHANNELS,
  MIX_SAMPLE_RATE,
  type MixMusic,
  musicForExport,
} from "./audioMix";
import { CanvasRenderer } from "./CanvasRenderer";
import { ClipReader } from "./clipReader";
import {
  type AudioSegment,
  collectAudioSegments,
  slideFrameLayout,
} from "./exportTimeline";
import {
  type FileStream,
  openFileStream,
  openScratchFile,
  type SavedFile,
} from "./fileStream";
import { renderTransitionFrame } from "./transitions";
import { AUDIO_BITRATE, exportConfig } from "./types";

const AUDIO_WINDOW_SAMPLES = 20 * MIX_SAMPLE_RATE;
const PROGRESS_INTERVAL_MS = 100;
// Opus packets are 20 ms and AAC packets hold 1024 samples. The bound for the
// space that a fast-start MP4 keeps for its index uses 10 ms, to be safe.
const SHORTEST_AUDIO_PACKET_SAMPLES = MIX_SAMPLE_RATE / 100;

// The export runs in a worker, which has no document and no
// OfflineAudioContext. The caller gives the canvases and the audio mix.
export interface ExportEnvironment {
  mixer(segments: AudioSegment[], music: MixMusic): PcmMixer;
  surface: RenderSurface;
}

// Mixes MIX_CHANNELS channels at MIX_SAMPLE_RATE into one f32-planar array.
export interface PcmMixer {
  close(): void;
  mix(startSample: number, length: number): Promise<Float32Array<ArrayBuffer>>;
}

export interface VideoContainer {
  codec: VideoCodec;
  format: "mp4" | "webm";
}

type SlideReaders = Map<number, ClipReader>;

export class WebCodecsExporter {
  private cancelled = false;
  private container: VideoContainer;
  private environment: ExportEnvironment;
  private file: FileStream | null = null;
  private options: ExportOptions;
  private output: null | Output = null;

  constructor(
    options: ExportOptions,
    container: VideoContainer,
    environment: ExportEnvironment
  ) {
    this.options = options;
    this.container = container;
    this.environment = environment;
  }

  cancel(): void {
    this.cancelled = true;
    this.file?.discard();
    void this.output?.cancel();
  }

  // With a destination, the file streams to disk and only its size returns.
  async export(
    slides: Slide[],
    photos: Record<string, Photo>,
    layouts: CollageLayout[],
    onProgress: (progress: ExportProgress) => void,
    destination?: FileSystemFileHandle
  ): Promise<Blob | SavedFile> {
    try {
      return await this.write(slides, photos, layouts, onProgress, destination);
    } catch (error) {
      this.file?.discard();
      await this.output?.cancel();
      throw error;
    }
  }

  private async findAudioCodec(): Promise<AudioCodec | null> {
    const candidates: AudioCodec[] =
      this.container.format === "mp4" ? ["aac", "opus"] : ["opus", "vorbis"];
    const codec = await getFirstEncodableAudioCodec(candidates, {
      bitrate: AUDIO_BITRATE,
      numberOfChannels: MIX_CHANNELS,
      sampleRate: MIX_SAMPLE_RATE,
    });
    if (!codec) {
      console.warn("No audio encoder is available, so the export is silent");
    }
    return codec;
  }

  private throwIfCancelled(): void {
    if (this.cancelled) throw new Error("Export cancelled");
  }

  private async write(
    slides: Slide[],
    photos: Record<string, Photo>,
    layouts: CollageLayout[],
    onProgress: (progress: ExportProgress) => void,
    destination: FileSystemFileHandle | undefined
  ): Promise<Blob | SavedFile> {
    const { fps } = this.options;
    const { bitrate, height, width } = exportConfig(this.options);
    const frameLayout = slideFrameLayout(slides, fps);
    const totalFrames = frameLayout.reduce((sum, s) => sum + s.frames, 0);

    onProgress({
      currentFrame: 0,
      estimatedTimeRemaining: null,
      percentage: 0,
      status: "preparing",
      totalFrames,
    });

    const renderer = new CanvasRenderer(
      width,
      height,
      this.options.settings,
      this.environment.surface
    );
    await renderer.holdImagesFor(slides.slice(0, 1), photos, layouts);
    this.throwIfCancelled();

    const scratch = destination ? null : await openScratchFile();
    this.file = destination ? await openFileStream(destination) : scratch;
    this.throwIfCancelled();
    const buffer = this.file ? null : new BufferTarget();
    const target =
      buffer ?? new StreamTarget(this.file!.stream, { chunked: true });
    const output = new Output({
      format:
        this.container.format === "mp4"
          ? new Mp4OutputFormat({
              fastStart: this.file ? "reserve" : "in-memory",
            })
          : new WebMOutputFormat(),
      target,
    });
    this.output = output;
    const videoSource = new CanvasSource(renderer.getCanvas(), {
      codec: this.container.codec,
      quality: new Quality({ bitrate }),
    });
    output.addVideoTrack(videoSource, {
      frameRate: fps,
      maximumPacketCount: totalFrames,
    });

    const audioSegments = collectAudioSegments(slides, photos, fps);
    const music = musicForExport(
      this.options.audioTracks ?? [],
      audioSegments,
      totalFrames / fps
    );
    const audioCodec =
      audioSegments.length > 0 || music.tracks.length > 0
        ? await this.findAudioCodec()
        : null;
    const audioSource = audioCodec
      ? new AudioSampleSource({ bitrate: AUDIO_BITRATE, codec: audioCodec })
      : null;
    const totalSamples = Math.round((totalFrames / fps) * MIX_SAMPLE_RATE);
    if (audioSource) {
      output.addAudioTrack(audioSource, {
        maximumPacketCount:
          Math.ceil(totalSamples / SHORTEST_AUDIO_PACKET_SAMPLES) + 16,
      });
    }
    const mixer = audioSource
      ? this.environment.mixer(audioSegments, music)
      : null;
    let mixedSamples = 0;
    const addAudioUntil = async (sample: number) => {
      if (!mixer || !audioSource) return;
      while (mixedSamples < Math.min(sample, totalSamples)) {
        const length = Math.min(
          AUDIO_WINDOW_SAMPLES,
          totalSamples - mixedSamples
        );
        const sample = new AudioSample({
          data: await mixer.mix(mixedSamples, length),
          format: "f32-planar",
          numberOfChannels: MIX_CHANNELS,
          sampleRate: MIX_SAMPLE_RATE,
          timestamp: mixedSamples / MIX_SAMPLE_RATE,
        });
        await audioSource.add(sample);
        sample.close();
        mixedSamples += length;
      }
    };

    await output.start();

    const beats = sortedTimelineBeats(this.options.audioTracks ?? []);
    const pulse = this.options.settings?.beatPulse ?? 0;
    const startTime = performance.now();
    let lastReportTime = 0;
    let frameIndex = 0;
    const addFrame = async () => {
      this.throwIfCancelled();
      renderer.zoomFrame(beatPulseScale(frameIndex / fps, beats, pulse));
      await addAudioUntil(Math.round((frameIndex / fps) * MIX_SAMPLE_RATE) + 1);
      await videoSource.add(frameIndex / fps, 1 / fps);
      frameIndex++;
      const now = performance.now();
      if (now - lastReportTime >= PROGRESS_INTERVAL_MS) {
        lastReportTime = now;
        reportRendering(onProgress, frameIndex, totalFrames, startTime);
      }
    };

    const openReaders = async (slideIndex: number): Promise<SlideReaders> => {
      const slide = slides[slideIndex];
      const readers: SlideReaders = new Map();
      if (slide.blurred) return readers;
      for (const [slotIndex, photoId] of slide.photoIds.entries()) {
        const photo = photos[photoId];
        if (!isVideo(photo)) continue;
        const range = clipRange(photo, slide.slotCrops?.[slotIndex]);
        const count = Math.min(
          frameLayout[slideIndex].frames,
          clipPlayFrames(range, fps)
        );
        const timestamps = Array.from(
          { length: count },
          (_, i) => photo.video.startTime + clipSecondsAt(range, i, fps)
        );
        readers.set(slotIndex, await ClipReader.open(photo.file, timestamps));
      }
      return readers;
    };
    const showFrames = async (
      slide: Slide,
      readers: SlideReaders,
      frameInSlide: number
    ) => {
      for (const [slotIndex, reader] of readers) {
        renderer.setSlotSource(
          slide.id,
          slotIndex,
          await reader.frameAt(frameInSlide)
        );
      }
    };

    const openReaderSets = new Set<SlideReaders>();
    const track = async (readers: Promise<SlideReaders>) => {
      const opened = await readers;
      openReaderSets.add(opened);
      return opened;
    };
    const release = (slide: Slide, readers: SlideReaders) => {
      for (const reader of readers.values()) reader.close();
      openReaderSets.delete(readers);
      renderer.releaseSlide(slide.id);
    };

    try {
      let readers = slides.length > 0 ? await track(openReaders(0)) : null;
      for (let slideIndex = 0; slideIndex < slides.length; slideIndex++) {
        const slide = slides[slideIndex];
        const nextSlide = slides[slideIndex + 1];
        const { contentFrames, frames, transitionFrames } =
          frameLayout[slideIndex];
        const currentReaders = readers ?? new Map();

        for (let frame = 0; frame < contentFrames; frame++) {
          await showFrames(slide, currentReaders, frame);
          renderer.renderSlide(slide, photos, layouts, { frame, frames });
          await addFrame();
        }

        let nextReaders: null | SlideReaders = null;
        if (nextSlide) {
          await renderer.holdImagesFor([slide, nextSlide], photos, layouts);
          nextReaders = await track(openReaders(slideIndex + 1));
        }
        for (let frame = 0; frame < transitionFrames; frame++) {
          await showFrames(slide, currentReaders, contentFrames + frame);
          await showFrames(nextSlide, nextReaders ?? new Map(), 0);
          renderTransitionFrame(slide.transition.type, {
            ctx: renderer.getContext(),
            height,
            incomingSlide: nextSlide,
            incomingTime: {
              frame: 0,
              frames: frameLayout[slideIndex + 1].frames,
            },
            layouts,
            outgoingSlide: slide,
            outgoingTime: { frame: contentFrames + frame, frames },
            progress: frame / transitionFrames,
            renderer,
            width,
          });
          await addFrame();
        }

        release(slide, currentReaders);
        readers = nextReaders;
      }

      await addAudioUntil(totalSamples);
    } finally {
      for (const readers of openReaderSets) {
        for (const reader of readers.values()) reader.close();
      }
      mixer?.close();
    }

    onProgress({
      currentFrame: totalFrames,
      estimatedTimeRemaining: 0,
      percentage: 100,
      status: "encoding",
      totalFrames,
    });
    await output.finalize();
    this.throwIfCancelled();

    const result = destination
      ? { name: destination.name, size: (await destination.getFile()).size }
      : new Blob([buffer?.buffer ?? (await scratch!.file())], {
          type: this.container.format === "mp4" ? "video/mp4" : "video/webm",
        });
    onProgress({
      currentFrame: totalFrames,
      estimatedTimeRemaining: null,
      percentage: 100,
      status: "complete",
      totalFrames,
    });
    return result;
  }
}

export async function probeVideoContainer(
  options: ExportOptions
): Promise<null | VideoContainer> {
  if (typeof VideoEncoder === "undefined") return null;
  const { bitrate, height, width } = exportConfig(options);
  const query = {
    frameRate: options.fps,
    height,
    quality: new Quality({ bitrate }),
    width,
  };
  const mp4Codec = await getFirstEncodableVideoCodec(["avc"], query);
  if (mp4Codec) return { codec: mp4Codec, format: "mp4" };
  const webmCodec = await getFirstEncodableVideoCodec(["vp9", "vp8"], query);
  if (webmCodec) return { codec: webmCodec, format: "webm" };
  return null;
}

function reportRendering(
  onProgress: (progress: ExportProgress) => void,
  currentFrame: number,
  totalFrames: number,
  startTime: number
): void {
  const elapsedSeconds = (performance.now() - startTime) / 1000;
  const framesPerSecond = currentFrame / elapsedSeconds;
  onProgress({
    currentFrame,
    estimatedTimeRemaining:
      framesPerSecond > 0
        ? (totalFrames - currentFrame) / framesPerSecond
        : null,
    percentage: (currentFrame / totalFrames) * 100,
    status: "rendering",
    totalFrames,
  });
}
