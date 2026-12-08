import type { CollageLayout, Photo, Slide } from "@/types";

import type { MixMusic } from "./audioMix";
import type { AudioSegment } from "./exportTimeline";
import type { SavedFile } from "./fileStream";
import type { ExportOptions, ExportProgress } from "./types";
import type { VideoContainer } from "./WebCodecsExporter";

export type FromExportWorker =
  | { length: number; start: number; type: "mix" }
  | { message: string; type: "error" }
  | { music: MixMusic; segments: AudioSegment[]; type: "mix-open" }
  | { progress: ExportProgress; type: "progress" }
  | { result: Blob | SavedFile; type: "done" };

export type ToExportWorker =
  | {
      container: VideoContainer;
      destination?: FileSystemFileHandle;
      layouts: CollageLayout[];
      options: ExportOptions;
      photos: Record<string, Photo>;
      slides: Slide[];
      type: "start";
    }
  | { data: Float32Array<ArrayBuffer>; type: "mixed" }
  | { message: string; type: "mix-failed" }
  | { type: "cancel" };
