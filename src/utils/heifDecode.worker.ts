import libheif from "libheif-js/libheif-wasm/libheif-bundle.mjs";

export type HeifDecodeReply = { blob: Blob } | { error: string };

self.onmessage = async (event: MessageEvent<Blob>) => {
  try {
    postMessage({ blob: await decode(event.data) } satisfies HeifDecodeReply);
  } catch (error) {
    postMessage({
      error: error instanceof Error ? error.message : String(error),
    } satisfies HeifDecodeReply);
  }
};

async function decode(file: Blob): Promise<Blob> {
  const { HeifDecoder } = libheif();
  const images = new HeifDecoder().decode(
    new Uint8Array(await file.arrayBuffer())
  );
  const image = images.find((candidate) => candidate.is_primary()) ?? images[0];
  if (!image) throw new Error("The file has no image");

  const width = image.get_width();
  const height = image.get_height();
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No 2D context in the worker");
  const pixels = context.createImageData(width, height);
  await new Promise<void>((resolve, reject) =>
    image.display(pixels, (result) =>
      result ? resolve() : reject(new Error("The image data is not valid"))
    )
  );
  context.putImageData(pixels, 0, 0);
  return canvas.convertToBlob(
    image.has_alpha_channel()
      ? { type: "image/png" }
      : { quality: 0.92, type: "image/jpeg" }
  );
}
