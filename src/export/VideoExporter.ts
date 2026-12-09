import type { AudioTrack, CollageLayout, Photo, Slide } from "@/types";

import { beatPulseScale, sortedTimelineBeats } from "@/audio/beatPulse";
import { musicGainCurve, musicSpan } from "@/audio/musicEnvelope";

import type { ExportOptions, ExportProgress, ResolutionConfig } from "./types";

import { CanvasRenderer } from "./CanvasRenderer";
import { renderTransitionFrame } from "./transitions";
import { exportConfig } from "./types";
import { workerSleep } from "./workerSleep";

const BASE_FPS = 30; // Slide durations are stored at 30fps

// MediaRecorder records in real time, so the music plays live into the
// recording. Clip sound is not part of this export, so the music does not duck.
class MusicPlayback {
  readonly audioTrack: MediaStreamTrack;
  private buffers: { buffer: AudioBuffer; track: AudioTrack }[];
  private context: AudioContext;
  private destination: MediaStreamAudioDestinationNode;
  private videoDuration: number;

  private constructor(
    context: AudioContext,
    buffers: { buffer: AudioBuffer; track: AudioTrack }[],
    videoDuration: number
  ) {
    this.context = context;
    this.buffers = buffers;
    this.videoDuration = videoDuration;
    this.destination = context.createMediaStreamDestination();
    this.audioTrack = this.destination.stream.getAudioTracks()[0];
  }

  static async prepare(
    tracks: AudioTrack[],
    videoDuration: number
  ): Promise<MusicPlayback | null> {
    const playing = tracks.filter(
      (track) => musicSpan(track, videoDuration) !== null
    );
    if (playing.length === 0) return null;
    const context = new AudioContext();
    const buffers = await Promise.all(
      playing.map(async (track) => ({
        buffer: await context.decodeAudioData(await track.file.arrayBuffer()),
        track,
      }))
    );
    await context.resume();
    return new MusicPlayback(context, buffers, videoDuration);
  }

  close(): void {
    if (this.context.state !== "closed") void this.context.close();
  }

  start(): void {
    const origin = this.context.currentTime;
    const envelope = { duckRanges: [], videoDuration: this.videoDuration };
    for (const { buffer, track } of this.buffers) {
      const span = musicSpan(track, this.videoDuration);
      if (!span) continue;
      const duration = span.end - span.start;
      const gain = this.context.createGain();
      gain.gain.setValueCurveAtTime(
        musicGainCurve(track, span.start, span.end, envelope),
        origin + span.start,
        duration
      );
      gain.connect(this.destination);
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      source.start(origin + span.start, span.sourceStart, duration);
    }
  }
}

export class VideoExporter {
  private abortController: AbortController | null = null;
  private canvas: HTMLCanvasElement;
  private chunks: Blob[] = [];
  private config: ResolutionConfig;
  private mediaRecorder: MediaRecorder | null = null;
  private music: MusicPlayback | null = null;
  private options: ExportOptions;
  private renderer: CanvasRenderer;

  constructor(options: ExportOptions) {
    this.options = options;
    this.config = exportConfig(options);
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.config.width;
    this.canvas.height = this.config.height;
    this.renderer = new CanvasRenderer(
      this.config.width,
      this.config.height,
      options.settings
    );
  }

  cancel(): void {
    this.abortController?.abort();
    this.music?.close();
  }

  async export(
    slides: Slide[],
    photos: Record<string, Photo>,
    layouts: CollageLayout[],
    onProgress: (progress: ExportProgress) => void
  ): Promise<Blob> {
    this.abortController = new AbortController();
    const { fps } = this.options;

    // Calculate total frames at target fps
    const fpsRatio = fps / BASE_FPS;
    const totalFrames = Math.ceil(
      slides.reduce((sum, slide) => sum + slide.duration * fpsRatio, 0)
    );

    // Pre-load all images
    onProgress({
      currentFrame: 0,
      estimatedTimeRemaining: null,
      percentage: 0,
      status: "preparing",
      totalFrames,
    });
    await this.renderer.holdImagesFor(slides.slice(0, 1), photos, layouts);

    // Check for abort
    if (this.abortController.signal.aborted) {
      throw new Error("Export cancelled");
    }

    // Setup MediaRecorder with canvas stream
    // Pass fps to capture at the target frame rate
    const music = await MusicPlayback.prepare(
      this.options.audioTracks ?? [],
      totalFrames / fps
    );
    this.music = music;
    const stream = this.canvas.captureStream(fps);
    if (music) stream.addTrack(music.audioTrack);
    const mimeType = this.getSupportedMimeType();

    this.mediaRecorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: this.config.bitrate,
    });

    this.chunks = [];
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };

    // Start recording
    this.mediaRecorder.start(100); // Collect data every 100ms
    music?.start();

    // Render frame by frame
    onProgress({
      currentFrame: 0,
      estimatedTimeRemaining: null,
      percentage: 0,
      status: "rendering",
      totalFrames,
    });

    const beats = sortedTimelineBeats(this.options.audioTracks ?? []);
    const pulse = this.options.settings?.beatPulse ?? 0;
    const startTime = Date.now();
    let currentFrame = 0;

    // Copy images to main renderer's canvas
    const ctx = this.canvas.getContext("2d")!;

    for (let slideIndex = 0; slideIndex < slides.length; slideIndex++) {
      if (this.abortController.signal.aborted) {
        this.mediaRecorder.stop();
        throw new Error("Export cancelled");
      }

      const slide = slides[slideIndex];
      const nextSlide = slides[slideIndex + 1];
      const transitionDurationBase = nextSlide ? slide.transition.duration : 0;
      const transitionDuration = Math.ceil(transitionDurationBase * fpsRatio);
      const slideFrames = Math.ceil(slide.duration * fpsRatio);
      const slideContentDuration = slideFrames - transitionDuration;
      const nextSlideFrames = nextSlide
        ? Math.ceil(nextSlide.duration * fpsRatio)
        : 0;
      // The recording runs in real time, so the next photos decode while
      // this slide records. A cancel can stop the export before it waits.
      const imagesHeld = this.renderer.holdImagesFor(
        nextSlide ? [slide, nextSlide] : [slide],
        photos,
        layouts
      );
      imagesHeld.catch(() => {});

      // Render slide content frames
      for (let frame = 0; frame < slideContentDuration; frame++) {
        if (this.abortController.signal.aborted) {
          this.mediaRecorder.stop();
          throw new Error("Export cancelled");
        }

        this.renderer.renderSlide(slide, photos, layouts, {
          frame,
          frames: slideFrames,
        });
        this.renderer.zoomFrame(
          beatPulseScale(currentFrame / fps, beats, pulse)
        );
        ctx.drawImage(this.renderer.getCanvas(), 0, 0);
        await this.waitForNextFrame(currentFrame, startTime);
        currentFrame++;
        this.updateProgress(onProgress, currentFrame, totalFrames, startTime);
      }

      await imagesHeld;
      // Render transition frames
      if (nextSlide && transitionDuration > 0) {
        for (let frame = 0; frame < transitionDuration; frame++) {
          if (this.abortController.signal.aborted) {
            this.mediaRecorder.stop();
            throw new Error("Export cancelled");
          }

          const progress = frame / transitionDuration;
          renderTransitionFrame(slide.transition.type, {
            ctx: this.renderer.getContext(),
            height: this.config.height,
            incomingSlide: nextSlide,
            incomingTime: { frame: 0, frames: nextSlideFrames },
            layouts,
            outgoingSlide: slide,
            outgoingTime: {
              frame: slideContentDuration + frame,
              frames: slideFrames,
            },
            progress,
            renderer: this.renderer,
            width: this.config.width,
          });
          this.renderer.zoomFrame(
            beatPulseScale(currentFrame / fps, beats, pulse)
          );
          ctx.drawImage(this.renderer.getCanvas(), 0, 0);
          await this.waitForNextFrame(currentFrame, startTime);
          currentFrame++;
          this.updateProgress(onProgress, currentFrame, totalFrames, startTime);
        }
      }
      this.renderer.releaseSlide(slide.id);
    }

    // Stop recording and wait for final data
    onProgress({
      currentFrame: totalFrames,
      estimatedTimeRemaining: 0,
      percentage: 100,
      status: "encoding",
      totalFrames,
    });

    return new Promise((resolve, reject) => {
      this.mediaRecorder!.onstop = () => {
        this.music?.close();
        const blob = new Blob(this.chunks, { type: mimeType });
        onProgress({
          currentFrame: totalFrames,
          estimatedTimeRemaining: null,
          percentage: 100,
          status: "complete",
          totalFrames,
        });
        resolve(blob);
      };
      this.mediaRecorder!.onerror = (e) => reject(e);
      this.mediaRecorder!.stop();
    });
  }

  private getSupportedMimeType(): string {
    const types = [
      "video/mp4;codecs=h264",
      "video/mp4",
      "video/webm;codecs=h264",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ];

    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }

    return "video/webm";
  }

  private updateProgress(
    onProgress: (p: ExportProgress) => void,
    currentFrame: number,
    totalFrames: number,
    startTime: number
  ): void {
    const percentage = (currentFrame / totalFrames) * 100;
    const elapsed = (Date.now() - startTime) / 1000;
    const framesPerSecond = currentFrame / elapsed;
    const remainingFrames = totalFrames - currentFrame;
    const estimatedTimeRemaining =
      framesPerSecond > 0 ? remainingFrames / framesPerSecond : null;

    onProgress({
      currentFrame,
      estimatedTimeRemaining,
      percentage,
      status: "rendering",
      totalFrames,
    });
  }

  private async waitForNextFrame(
    currentFrame: number,
    startTime: number
  ): Promise<void> {
    // Calculate when the next frame should be displayed based on elapsed time
    const frameDuration = 1000 / this.options.fps;
    const targetTime = startTime + (currentFrame + 1) * frameDuration;
    const now = Date.now();
    const waitTime = Math.max(0, targetTime - now);

    if (waitTime > 0) {
      await workerSleep(waitTime);
    }
  }
}
