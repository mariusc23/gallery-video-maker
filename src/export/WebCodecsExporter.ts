import {
  BufferTarget,
  CanvasSource,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  Quality,
  type VideoCodec,
  WebMOutputFormat,
} from "mediabunny";

import type { CollageLayout, Photo, Slide } from "@/types";

import type { ExportOptions, ExportProgress } from "./types";

import { CanvasRenderer } from "./CanvasRenderer";
import { renderTransitionFrame } from "./transitions";
import { RESOLUTION_CONFIGS } from "./types";

const BASE_FPS = 30;
const PROGRESS_INTERVAL_MS = 100;

interface Container {
  codec: VideoCodec;
  format: "mp4" | "webm";
}

export class WebCodecsExporter {
  private cancelled = false;
  private container: Container;
  private options: ExportOptions;
  private output: null | Output = null;

  private constructor(options: ExportOptions, container: Container) {
    this.options = options;
    this.container = container;
  }

  static async create(
    options: ExportOptions
  ): Promise<null | WebCodecsExporter> {
    if (typeof VideoEncoder === "undefined") return null;
    const { bitrate, height, width } = RESOLUTION_CONFIGS[options.resolution];
    const query = {
      frameRate: options.fps,
      height,
      quality: new Quality({ bitrate }),
      width,
    };
    const mp4Codec = await getFirstEncodableVideoCodec(["avc"], query);
    if (mp4Codec) {
      return new WebCodecsExporter(options, { codec: mp4Codec, format: "mp4" });
    }
    const webmCodec = await getFirstEncodableVideoCodec(["vp9", "vp8"], query);
    if (webmCodec) {
      return new WebCodecsExporter(options, {
        codec: webmCodec,
        format: "webm",
      });
    }
    return null;
  }

  cancel(): void {
    this.cancelled = true;
    void this.output?.cancel();
  }

  async export(
    slides: Slide[],
    photos: Record<string, Photo>,
    layouts: CollageLayout[],
    onProgress: (progress: ExportProgress) => void
  ): Promise<Blob> {
    const { fps } = this.options;
    const { bitrate, height, width } =
      RESOLUTION_CONFIGS[this.options.resolution];
    const fpsRatio = fps / BASE_FPS;
    const totalFrames = Math.ceil(
      slides.reduce((sum, slide) => sum + slide.duration * fpsRatio, 0)
    );

    onProgress({
      currentFrame: 0,
      estimatedTimeRemaining: null,
      percentage: 0,
      status: "preparing",
      totalFrames,
    });

    const renderer = new CanvasRenderer(width, height);
    await renderer.preloadImages(photos);
    this.throwIfCancelled();

    const target = new BufferTarget();
    const output = new Output({
      format:
        this.container.format === "mp4"
          ? new Mp4OutputFormat({ fastStart: "in-memory" })
          : new WebMOutputFormat(),
      target,
    });
    this.output = output;
    const source = new CanvasSource(renderer.getCanvas(), {
      codec: this.container.codec,
      quality: new Quality({ bitrate }),
    });
    output.addVideoTrack(source, { frameRate: fps });
    await output.start();

    const startTime = performance.now();
    let lastReportTime = 0;
    let frameIndex = 0;
    const addFrame = async () => {
      this.throwIfCancelled();
      await source.add(frameIndex / fps, 1 / fps);
      frameIndex++;
      const now = performance.now();
      if (now - lastReportTime >= PROGRESS_INTERVAL_MS) {
        lastReportTime = now;
        reportRendering(onProgress, frameIndex, totalFrames, startTime);
      }
    };

    for (let slideIndex = 0; slideIndex < slides.length; slideIndex++) {
      const slide = slides[slideIndex];
      const nextSlide = slides[slideIndex + 1];
      const transitionFrames = nextSlide
        ? Math.ceil(slide.transition.duration * fpsRatio)
        : 0;
      const contentFrames =
        Math.ceil(slide.duration * fpsRatio) - transitionFrames;

      renderer.renderSlide(slide, photos, layouts);
      for (let frame = 0; frame < contentFrames; frame++) {
        await addFrame();
      }

      for (let frame = 0; frame < transitionFrames; frame++) {
        renderTransitionFrame(slide.transition.type, {
          ctx: renderer.getContext(),
          height,
          incomingSlide: nextSlide,
          layouts,
          outgoingSlide: slide,
          progress: frame / transitionFrames,
          renderer,
          width,
        });
        await addFrame();
      }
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

    onProgress({
      currentFrame: totalFrames,
      estimatedTimeRemaining: null,
      percentage: 100,
      status: "complete",
      totalFrames,
    });
    return new Blob([target.buffer!], {
      type: this.container.format === "mp4" ? "video/mp4" : "video/webm",
    });
  }

  private throwIfCancelled(): void {
    if (this.cancelled) throw new Error("Export cancelled");
  }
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
