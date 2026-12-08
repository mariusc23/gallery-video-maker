import type { MixMusic } from "./audioMix";
import type { AudioSegment } from "./exportTimeline";
import type { FromExportWorker, ToExportWorker } from "./exportWorkerMessages";

import { offscreenSurface } from "./renderSurface";
import { type PcmMixer, WebCodecsExporter } from "./WebCodecsExporter";

let exporter: null | WebCodecsExporter = null;
let pendingMix: null | {
  reject: (error: Error) => void;
  resolve: (data: Float32Array<ArrayBuffer>) => void;
} = null;

function mainThreadMixer(segments: AudioSegment[], music: MixMusic): PcmMixer {
  post({ music, segments, type: "mix-open" });
  return {
    close: () => {},
    mix: (start, length) =>
      new Promise((resolve, reject) => {
        pendingMix = { reject, resolve };
        post({ length, start, type: "mix" });
      }),
  };
}

function post(message: FromExportWorker): void {
  self.postMessage(message);
}

self.onmessage = async (event: MessageEvent<ToExportWorker>) => {
  const message = event.data;
  switch (message.type) {
    case "cancel":
      exporter?.cancel();
      break;
    case "mix-failed":
      pendingMix?.reject(new Error(message.message));
      pendingMix = null;
      break;
    case "mixed":
      pendingMix?.resolve(message.data);
      pendingMix = null;
      break;
    case "start":
      exporter = new WebCodecsExporter(message.options, message.container, {
        mixer: mainThreadMixer,
        surface: offscreenSurface,
      });
      try {
        const result = await exporter.export(
          message.slides,
          message.photos,
          message.layouts,
          (progress) => post({ progress, type: "progress" }),
          message.destination
        );
        post({ result, type: "done" });
      } catch (error) {
        post({
          message: error instanceof Error ? error.message : String(error),
          type: "error",
        });
      }
      break;
  }
};
