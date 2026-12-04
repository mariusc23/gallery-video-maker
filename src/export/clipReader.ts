import {
  ALL_FORMATS,
  BlobSource,
  CanvasSink,
  Input,
  type WrappedCanvas,
} from "mediabunny";

import type { FrameSource } from "./CanvasRenderer";

export class ClipReader {
  private current: FrameSource | null = null;
  private currentIndex = -1;
  private frames: AsyncGenerator<null | WrappedCanvas>;
  private input: Input;
  private lastIndex: number;

  private constructor(
    input: Input,
    frames: AsyncGenerator<null | WrappedCanvas>,
    frameCount: number
  ) {
    this.input = input;
    this.frames = frames;
    this.lastIndex = frameCount - 1;
  }

  static async open(file: File, timestamps: number[]): Promise<ClipReader> {
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(file),
    });
    const track = await input.getPrimaryVideoTrack();
    if (!track) {
      input.dispose();
      throw new Error(`${file.name} has no video track`);
    }
    const frames = new CanvasSink(track).canvasesAtTimestamps(timestamps);
    return new ClipReader(input, frames, timestamps.length);
  }

  close(): void {
    void this.frames.return(undefined);
    this.input.dispose();
  }

  async frameAt(index: number): Promise<FrameSource> {
    const target = Math.min(index, this.lastIndex);
    while (this.currentIndex < target) {
      const next = await this.frames.next();
      if (next.done) break;
      this.currentIndex++;
      if (next.value) this.current = next.value.canvas;
    }
    if (!this.current) throw new Error("Could not decode a video frame");
    return this.current;
  }
}
