export interface GrayImage {
  data: Float32Array;
  height: number;
  width: number;
}

const HASH_WIDTH = 9;
const HASH_HEIGHT = 8;

// Compares each pixel of a 9x8 copy with its right neighbor, so the 64 bits
// follow the gradients and do not change with brightness or scale.
export function differenceHash(image: GrayImage): string {
  const small = resizeGray(image, HASH_WIDTH, HASH_HEIGHT);
  let hex = "";
  for (let y = 0; y < HASH_HEIGHT; y++) {
    let byte = 0;
    for (let x = 0; x < HASH_WIDTH - 1; x++) {
      const left = small.data[y * HASH_WIDTH + x];
      const right = small.data[y * HASH_WIDTH + x + 1];
      byte = (byte << 1) | (left > right ? 1 : 0);
    }
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}

export function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return Math.max(a.length, b.length) * 4;
  let distance = 0;
  for (let i = 0; i < a.length; i += 8) {
    let bits =
      (parseInt(a.slice(i, i + 8), 16) ^ parseInt(b.slice(i, i + 8), 16)) >>> 0;
    while (bits) {
      bits &= bits - 1;
      distance++;
    }
  }
  return distance;
}

export function laplacianVariance(image: GrayImage): number {
  const { data, height, width } = image;
  if (width < 3 || height < 3) return 0;
  let sum = 0;
  let sumOfSquares = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const value =
        data[i - width] +
        data[i + width] +
        data[i - 1] +
        data[i + 1] -
        4 * data[i];
      sum += value;
      sumOfSquares += value * value;
      count++;
    }
  }
  const mean = sum / count;
  return sumOfSquares / count - mean * mean;
}

// Area average, so that every source pixel counts and fine noise does not
// alias into the hash.
export function resizeGray(
  image: GrayImage,
  width: number,
  height: number
): GrayImage {
  const data = new Float32Array(width * height);
  const scaleX = image.width / width;
  const scaleY = image.height / height;
  for (let y = 0; y < height; y++) {
    const top = y * scaleY;
    const bottom = top + scaleY;
    for (let x = 0; x < width; x++) {
      const left = x * scaleX;
      const right = left + scaleX;
      let total = 0;
      let weight = 0;
      for (let sy = Math.floor(top); sy < Math.ceil(bottom); sy++) {
        const wy = Math.min(bottom, sy + 1) - Math.max(top, sy);
        for (let sx = Math.floor(left); sx < Math.ceil(right); sx++) {
          const w = wy * (Math.min(right, sx + 1) - Math.max(left, sx));
          total += image.data[sy * image.width + sx] * w;
          weight += w;
        }
      }
      data[y * width + x] = weight > 0 ? total / weight : 0;
    }
  }
  return { data, height, width };
}

export function rgbaToGray(
  rgba: ArrayLike<number>,
  width: number,
  height: number
): GrayImage {
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i++) {
    data[i] =
      0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  }
  return { data, height, width };
}
