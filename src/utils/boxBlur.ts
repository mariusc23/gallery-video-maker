export interface Pixels {
  data: Uint8ClampedArray;
  height: number;
  width: number;
}

const PASSES = 3;

// The radius of a box whose variance, added over all passes, is sigma².
export function boxRadius(sigma: number): number {
  return Math.round((Math.sqrt((12 * sigma * sigma) / PASSES + 1) - 1) / 2);
}

// Three box blurs in sequence come close to a Gaussian blur. The canvas
// blur filter is not available in Safari, so the backdrop uses this.
export function gaussianBlur(pixels: Pixels, sigma: number): void {
  const radius = boxRadius(sigma);
  if (radius < 1) return;
  const { data, height, width } = pixels;
  const scratch = new Uint8ClampedArray(data.length);
  for (let pass = 0; pass < PASSES; pass++) {
    boxBlur(data, scratch, width, height, 4, width * 4, radius);
    boxBlur(scratch, data, height, width, width * 4, 4, radius);
  }
}

// Blurs each line of `count` pixels along one axis. Pixels outside the
// image take the value of the nearest edge pixel, so the edges stay bright.
function boxBlur(
  source: Uint8ClampedArray,
  target: Uint8ClampedArray,
  count: number,
  lines: number,
  step: number,
  lineStep: number,
  radius: number
): void {
  const size = 2 * radius + 1;
  const last = count - 1;
  for (let line = 0; line < lines; line++) {
    const start = line * lineStep;
    for (let channel = 0; channel < 4; channel++) {
      const at = (index: number) =>
        source[start + Math.min(last, Math.max(0, index)) * step + channel];
      let sum = 0;
      for (let index = -radius; index <= radius; index++) sum += at(index);
      for (let index = 0; index < count; index++) {
        target[start + index * step + channel] = sum / size;
        sum += at(index + radius + 1) - at(index - radius);
      }
    }
  }
}
