export const PEAKS_PER_SECOND = 50;

// Decoding at a low rate keeps memory small; the peaks need no more detail.
const DECODE_SAMPLE_RATE = 8000;

const cache = new WeakMap<File, Promise<Float32Array | null>>();

export function computePeaks(
  channels: readonly Float32Array[],
  bucketCount: number
): Float32Array {
  const peaks = new Float32Array(Math.max(0, bucketCount));
  const length = channels[0]?.length ?? 0;
  if (length === 0 || bucketCount <= 0) return peaks;
  const bucketSize = length / bucketCount;
  for (let bucket = 0; bucket < bucketCount; bucket++) {
    const from = Math.floor(bucket * bucketSize);
    const to = Math.max(from + 1, Math.floor((bucket + 1) * bucketSize));
    let peak = 0;
    for (const channel of channels) {
      for (let i = from; i < to && i < length; i++) {
        const value = Math.abs(channel[i]);
        if (value > peak) peak = value;
      }
    }
    peaks[bucket] = Math.min(1, peak);
  }
  return peaks;
}

export function loadPeaks(file: File): Promise<Float32Array | null> {
  let peaks = cache.get(file);
  if (!peaks) {
    peaks = decodePeaks(file);
    cache.set(file, peaks);
  }
  return peaks;
}

export function peaksInRange(
  peaks: Float32Array,
  fromSeconds: number,
  toSeconds: number
): Float32Array {
  const from = Math.max(0, Math.floor(fromSeconds * PEAKS_PER_SECOND));
  const to = Math.min(peaks.length, Math.ceil(toSeconds * PEAKS_PER_SECOND));
  return peaks.subarray(from, Math.max(from, to));
}

async function decodePeaks(file: File): Promise<Float32Array | null> {
  try {
    const context = new OfflineAudioContext(1, 1, DECODE_SAMPLE_RATE);
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i)
    );
    return computePeaks(
      channels,
      Math.ceil(buffer.duration * PEAKS_PER_SECOND)
    );
  } catch {
    return null;
  }
}
