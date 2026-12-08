export type PreviewImageReply =
  { blob: Blob; id: number } | { error: string; id: number };

export interface PreviewImageRequest {
  height: number;
  id: number;
  url: string;
  width: number;
}

self.onmessage = async (event: MessageEvent<PreviewImageRequest>) => {
  const { height, id, url, width } = event.data;
  try {
    const file = await (await fetch(url)).blob();
    const source = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    // An engine that does not apply the EXIF orientation gives a turned
    // image. The original then stays in use.
    const isTurned =
      width !== height &&
      source.width !== source.height &&
      width > height !== source.width > source.height;
    if (isTurned) {
      source.close();
      throw new Error("The image orientation does not match");
    }
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No 2D context in the worker");
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, width, height);
    source.close();
    const blob = await canvas.convertToBlob({
      quality: 0.9,
      type: "image/jpeg",
    });
    postMessage({ blob, id } satisfies PreviewImageReply);
  } catch (error) {
    postMessage({
      error: error instanceof Error ? error.message : String(error),
      id,
    } satisfies PreviewImageReply);
  }
};
