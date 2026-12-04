import { ANALYSIS_SAMPLE_RATE, type BeatAnalysis } from "./beatDetection";

type WorkerReply = { error: string } | { result: BeatAnalysis | null };

export async function analyzeBeats(file: File): Promise<BeatAnalysis | null> {
  const samples = await decodeMono(file);
  const worker = new Worker(
    new URL("./beatDetection.worker.ts", import.meta.url),
    { type: "module" }
  );
  try {
    const reply = await new Promise<WorkerReply>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<WorkerReply>) =>
        resolve(event.data);
      worker.onerror = (event) =>
        reject(new Error(event.message || "Beat detection failed"));
      worker.postMessage({ sampleRate: ANALYSIS_SAMPLE_RATE, samples }, [
        samples.buffer,
      ]);
    });
    if ("error" in reply) throw new Error(reply.error);
    return reply.result;
  } finally {
    worker.terminate();
  }
}

// decodeAudioData resamples to the rate of its context, which keeps the
// analysis input small.
async function decodeMono(file: File): Promise<Float32Array> {
  const context = new OfflineAudioContext(1, 1, ANALYSIS_SAMPLE_RATE);
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  const mono = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < mono.length; i++) {
      mono[i] += data[i] / buffer.numberOfChannels;
    }
  }
  return mono;
}
