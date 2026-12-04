export interface BeatAnalysis {
  beats: number[]; // seconds from the start of the samples
  bpm: number;
}

export interface OnsetEnvelope {
  frameRate: number; // envelope values per second
  values: Float32Array;
}

export const ANALYSIS_SAMPLE_RATE = 22_050;
export const MAX_BPM = 200;
export const MIN_BPM = 60;

const FRAME_SECONDS = 0.046;
const HOPS_PER_FRAME = 4;
const LOG_COMPRESSION = 100;
const LOCAL_MEAN_SECONDS = 0.5;
// Spectral flux peaks while a sharp onset is still in the later half of the
// window, so peaks come this much before the onset. Measured on click tracks.
const ONSET_LEAD_SECONDS = 0.013;
const PRIOR_BPM = 120;
const PRIOR_OCTAVES = 1;
const TIGHTNESS = 100;
const WEAK_BEAT_RATIO = 0.3;

export function detectBeats(
  samples: Float32Array,
  sampleRate: number
): BeatAnalysis | null {
  const envelope = onsetEnvelope(samples, sampleRate);
  const period = estimatePeriod(envelope);
  if (period === null) return null;

  const frames = trackBeats(envelope.values, period);
  if (frames.length < 2) return null;
  const beats = frames.map(
    (frame) =>
      refinePeak(envelope.values, frame) / envelope.frameRate +
      ONSET_LEAD_SECONDS
  );
  return { beats, bpm: 60 / meanInterval(beats, period / envelope.frameRate) };
}

export function estimatePeriod(envelope: OnsetEnvelope): null | number {
  const { frameRate, values } = envelope;
  const minLag = Math.max(1, Math.floor((frameRate * 60) / MAX_BPM));
  const maxLag = Math.min(
    values.length - 2,
    Math.ceil((frameRate * 60) / MIN_BPM)
  );
  if (maxLag <= minLag + 1) return null;

  const weighted = new Float64Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < values.length; i++) {
      sum += values[i] * values[i + lag];
    }
    const bpm = (60 * frameRate) / lag;
    const octaves = Math.log2(bpm / PRIOR_BPM) / PRIOR_OCTAVES;
    weighted[lag] =
      (sum / (values.length - lag)) * Math.exp(-0.5 * octaves * octaves);
  }

  let best = minLag;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (weighted[lag] > weighted[best]) best = lag;
  }
  if (weighted[best] <= 0) return null;
  return (
    best +
    parabolicOffset(weighted[best - 1], weighted[best], weighted[best + 1])
  );
}

// Spectral flux of log magnitudes, with the local mean removed so that only
// rises in energy remain. Frame times are window centres.
export function onsetEnvelope(
  samples: Float32Array,
  sampleRate: number
): OnsetEnvelope {
  const size = 2 ** Math.round(Math.log2(sampleRate * FRAME_SECONDS));
  const hop = size / HOPS_PER_FRAME;
  const window = hannWindow(size);
  const fft = createFft(size);
  const bins = size / 2;
  const previous = new Float64Array(bins);
  const re = new Float64Array(size);
  const im = new Float64Array(size);

  const padded = new Float32Array(samples.length + size);
  padded.set(samples, size / 2);
  const count = Math.max(0, Math.floor(samples.length / hop));
  const flux = new Float32Array(count);

  for (let frame = 0; frame < count; frame++) {
    const start = frame * hop;
    for (let i = 0; i < size; i++) {
      re[i] = padded[start + i] * window[i];
      im[i] = 0;
    }
    fft(re, im);
    let sum = 0;
    for (let bin = 1; bin < bins; bin++) {
      const magnitude = Math.log1p(
        LOG_COMPRESSION * Math.hypot(re[bin], im[bin])
      );
      if (frame > 0) sum += Math.max(0, magnitude - previous[bin]);
      previous[bin] = magnitude;
    }
    flux[frame] = sum;
  }

  const frameRate = sampleRate / hop;
  return {
    frameRate,
    values: normalize(
      subtractLocalMean(flux, Math.round(LOCAL_MEAN_SECONDS * frameRate))
    ),
  };
}

// Dynamic programming beat tracker after Ellis (2007): each beat adds its onset
// strength and pays a penalty for spacing that differs from the period.
export function trackBeats(envelope: Float32Array, period: number): number[] {
  const count = envelope.length;
  const score = new Float64Array(count);
  const previous = new Int32Array(count).fill(-1);
  const nearest = Math.max(1, Math.round(period / 2));
  const farthest = Math.max(nearest + 1, Math.round(period * 2));

  for (let t = 0; t < count; t++) {
    let best = 0;
    let bestFrame = -1;
    for (let gap = nearest; gap <= farthest && gap <= t; gap++) {
      const deviation = Math.log(gap / period);
      const candidate = score[t - gap] - TIGHTNESS * deviation * deviation;
      if (candidate > best) {
        best = candidate;
        bestFrame = t - gap;
      }
    }
    score[t] = envelope[t] + best;
    previous[t] = bestFrame;
  }

  let last = Math.max(0, count - Math.ceil(period));
  for (let t = last; t < count; t++) {
    if (score[t] > score[last]) last = t;
  }
  const beats: number[] = [];
  for (let t = last; t >= 0; t = previous[t]) beats.push(t);
  beats.reverse();
  return trimWeakBeats(beats, envelope);
}

function createFft(size: number): (re: Float64Array, im: Float64Array) => void {
  const levels = Math.log2(size);
  const reversed = new Uint32Array(size);
  for (let i = 0; i < size; i++) {
    let value = 0;
    for (let bit = 0; bit < levels; bit++)
      value |= ((i >> bit) & 1) << (levels - 1 - bit);
    reversed[i] = value;
  }
  const cos = new Float64Array(size / 2);
  const sin = new Float64Array(size / 2);
  for (let i = 0; i < size / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / size);
    sin[i] = -Math.sin((2 * Math.PI * i) / size);
  }

  return (re, im) => {
    for (let i = 0; i < size; i++) {
      const j = reversed[i];
      if (j > i) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let length = 2; length <= size; length *= 2) {
      const half = length / 2;
      const step = size / length;
      for (let start = 0; start < size; start += length) {
        for (let k = 0; k < half; k++) {
          const a = start + k;
          const b = a + half;
          const wr = cos[k * step];
          const wi = sin[k * step];
          const tr = re[b] * wr - im[b] * wi;
          const ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
  };
}

function hannWindow(size: number): Float64Array {
  const window = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
  }
  return window;
}

// Intervals near the expected period telescope to the span of each run of
// beats, which is finer than the envelope frame rate.
function meanInterval(beats: number[], expected: number): number {
  let sum = 0;
  let count = 0;
  for (let i = 1; i < beats.length; i++) {
    const interval = beats[i] - beats[i - 1];
    if (Math.abs(interval - expected) <= expected * 0.2) {
      sum += interval;
      count++;
    }
  }
  return count > 0 ? sum / count : expected;
}

function normalize(values: Float32Array): Float32Array {
  let sumSquares = 0;
  for (const value of values) sumSquares += value * value;
  const deviation = Math.sqrt(sumSquares / Math.max(1, values.length));
  if (deviation === 0) return values;
  return values.map((value) => value / deviation);
}

function parabolicOffset(left: number, center: number, right: number): number {
  const curvature = left - 2 * center + right;
  if (curvature >= 0) return 0;
  return Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / curvature));
}

function refinePeak(values: Float32Array, frame: number): number {
  if (frame <= 0 || frame >= values.length - 1) return frame;
  const center = values[frame];
  if (center < values[frame - 1] || center < values[frame + 1]) return frame;
  return frame + parabolicOffset(values[frame - 1], center, values[frame + 1]);
}

function subtractLocalMean(values: Float32Array, radius: number): Float32Array {
  const prefix = new Float64Array(values.length + 1);
  for (let i = 0; i < values.length; i++) prefix[i + 1] = prefix[i] + values[i];
  return values.map((value, i) => {
    const from = Math.max(0, i - radius);
    const to = Math.min(values.length, i + radius + 1);
    return Math.max(0, value - (prefix[to] - prefix[from]) / (to - from));
  });
}

function trimWeakBeats(beats: number[], envelope: Float32Array): number[] {
  if (beats.length === 0) return beats;
  const strength = (frame: number) =>
    Math.max(
      envelope[frame - 1] ?? 0,
      envelope[frame],
      envelope[frame + 1] ?? 0
    );
  const meanSquare =
    beats.reduce((sum, frame) => sum + strength(frame) ** 2, 0) / beats.length;
  const threshold = WEAK_BEAT_RATIO * Math.sqrt(meanSquare);
  let first = 0;
  let last = beats.length - 1;
  while (first <= last && strength(beats[first]) < threshold) first++;
  while (last >= first && strength(beats[last]) < threshold) last--;
  return beats.slice(first, last + 1);
}
