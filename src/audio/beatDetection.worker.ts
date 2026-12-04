import { detectBeats } from "./beatDetection";

self.onmessage = (
  event: MessageEvent<{ sampleRate: number; samples: Float32Array }>
) => {
  const { sampleRate, samples } = event.data;
  try {
    self.postMessage({ result: detectBeats(samples, sampleRate) });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
