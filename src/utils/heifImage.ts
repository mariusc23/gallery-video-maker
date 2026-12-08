import type { HeifDecodeReply } from "./heifDecode.worker";

const HEIF_FILE = /\.(heic|heif)$/i;

// Chromium and Firefox cannot show HEIF photos, so they get a decoded copy.
// The photo keeps the original file for project files and Final Cut.
export async function createImageUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  if (!isHeifFile(file) || (await canShow(url))) return url;
  try {
    const decoded = await decodeHeif(file);
    URL.revokeObjectURL(url);
    return URL.createObjectURL(decoded);
  } catch (error) {
    console.warn(`Could not decode ${file.name}`, error);
    return url;
  }
}

export function isHeifFile(file: File): boolean {
  return /^image\/hei[cf]/.test(file.type) || HEIF_FILE.test(file.name);
}

async function canShow(url: string): Promise<boolean> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return true;
  } catch {
    return false;
  }
}

// A new worker for each photo releases the decoder memory when it ends.
function decodeHeif(file: File): Promise<Blob> {
  const worker = new Worker(
    new URL("./heifDecode.worker.ts", import.meta.url),
    {
      type: "module",
    }
  );
  return new Promise<Blob>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<HeifDecodeReply>) => {
      if ("blob" in data) resolve(data.blob);
      else reject(new Error(data.error));
    };
    worker.onerror = (event) => {
      reject(new Error(event.message || "The HEIF decoder did not start"));
    };
    worker.postMessage(file);
  }).finally(() => worker.terminate());
}
