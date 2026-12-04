import { FaceDetector } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";

import type { FaceBox } from "@/types";

import faceModelPath from "@/assets/models/blaze_face_short_range.tflite?url";

import { normalizeFaceBoxes } from "./faces";

let faceDetector: FaceDetector | null = null;
let initPromise: null | Promise<FaceDetector | null> = null;

// Undefined means that detection could not run, so a later analysis can try
// again. An empty list means that the image has no faces.
export async function detectFaces(
  img: HTMLCanvasElement | HTMLImageElement | OffscreenCanvas
): Promise<FaceBox[] | undefined> {
  try {
    const detector = await getDetector();
    if (!detector) return undefined;

    const boxes = detector
      .detect(img)
      .detections.flatMap((detection) =>
        detection.boundingBox ? [detection.boundingBox] : []
      );
    return normalizeFaceBoxes(boxes, img.width, img.height);
  } catch (error) {
    console.warn("Face detection failed:", error);
    return undefined;
  }
}

/**
 * Initialize the MediaPipe Face Detector (lazy, singleton)
 */
async function getDetector(): Promise<FaceDetector | null> {
  if (faceDetector) return faceDetector;

  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      faceDetector = await FaceDetector.createFromOptions(
        { wasmBinaryPath, wasmLoaderPath },
        {
          baseOptions: {
            delegate: "GPU",
            modelAssetPath: faceModelPath,
          },
          runningMode: "IMAGE",
        }
      );

      return faceDetector;
    } catch (error) {
      console.warn("Failed to initialize face detector:", error);
      return null;
    }
  })();

  return initPromise;
}
