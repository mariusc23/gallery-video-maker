export type Canvas = HTMLCanvasElement | OffscreenCanvas;

export type Context2D =
  CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type CreateCanvas<C extends Canvas = Canvas> = (
  width: number,
  height: number
) => C;

export function context2d(canvas: Canvas): Context2D {
  return canvas.getContext("2d") as Context2D;
}

export function createDomCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function createOffscreenCanvas(width: number, height: number) {
  return new OffscreenCanvas(width, height);
}
