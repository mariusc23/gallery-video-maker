import type { CollageLayout, Photo, Slide } from "@/types";

import type { FromExportWorker, ToExportWorker } from "./exportWorkerMessages";
import type { SavedFile } from "./fileStream";
import type { ExportOptions, ExportProgress } from "./types";

import { AudioMixer } from "./audioMix";
import { probeVideoContainer, type VideoContainer } from "./WebCodecsExporter";

// Renders and encodes in a worker, so the page stays responsive and a hidden
// tab does not slow the export. The audio mix needs OfflineAudioContext, which
// workers do not have, so the page mixes when the worker asks.
export class WorkerExporter {
  private cancelled = false;
  private container: VideoContainer;
  private mixer: AudioMixer | null = null;
  private options: ExportOptions;
  private worker: null | Worker = null;

  constructor(options: ExportOptions, container: VideoContainer) {
    this.options = options;
    this.container = container;
  }

  static async create(options: ExportOptions): Promise<null | WorkerExporter> {
    const container = await probeVideoContainer(options);
    return container ? new WorkerExporter(options, container) : null;
  }

  cancel(): void {
    this.cancelled = true;
    this.post({ type: "cancel" });
  }

  async export(
    slides: Slide[],
    photos: Record<string, Photo>,
    layouts: CollageLayout[],
    onProgress: (progress: ExportProgress) => void,
    destination?: FileSystemFileHandle
  ): Promise<Blob | SavedFile> {
    const worker = new Worker(new URL("./export.worker.ts", import.meta.url), {
      type: "module",
    });
    this.worker = worker;
    try {
      return await new Promise<Blob | SavedFile>((resolve, reject) => {
        worker.onmessage = (event: MessageEvent<FromExportWorker>) => {
          const message = event.data;
          switch (message.type) {
            case "done":
              resolve(message.result);
              break;
            case "error":
              reject(new Error(message.message));
              break;
            case "mix":
              mixPcm(this.mixer!, message.start, message.length).then(
                (data) => this.post({ data, type: "mixed" }, [data.buffer]),
                (error: unknown) =>
                  this.post({
                    message:
                      error instanceof Error ? error.message : String(error),
                    type: "mix-failed",
                  })
              );
              break;
            case "mix-open":
              this.mixer = new AudioMixer(message.segments, message.music);
              break;
            case "progress":
              onProgress(message.progress);
              break;
          }
        };
        worker.onerror = (event) => {
          event.preventDefault();
          reject(new Error(event.message || "The export worker stopped"));
        };
        this.post({
          container: this.container,
          destination,
          layouts,
          options: this.options,
          photos,
          slides,
          type: "start",
        });
        if (this.cancelled) this.post({ type: "cancel" });
      });
    } finally {
      this.mixer?.close();
      this.mixer = null;
      worker.terminate();
      this.worker = null;
    }
  }

  private post(message: ToExportWorker, transfer: Transferable[] = []): void {
    this.worker?.postMessage(message, transfer);
  }
}

async function mixPcm(
  mixer: AudioMixer,
  start: number,
  length: number
): Promise<Float32Array<ArrayBuffer>> {
  const buffer = await mixer.mix(start, length);
  const data = new Float32Array(buffer.length * buffer.numberOfChannels);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    buffer.copyFromChannel(
      data.subarray(channel * buffer.length, (channel + 1) * buffer.length),
      channel
    );
  }
  return data;
}
