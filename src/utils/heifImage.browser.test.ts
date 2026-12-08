import { describe, expect, it } from "vitest";

import { createImageUrl } from "./heifImage";
import { loadImage } from "./photoAnalysis";

const RED_BLUE_HEIC = [
  "AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAWhtZXRhAAAAAAAAACFoZGxyAAAAAAAA",
  "AABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAABjAABAAAAAAAAAOQA",
  "AAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAA5waXRtAAAAAAABAAAA6Glw",
  "cnAAAADJaXBjbwAAAHVodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNw",
  "AAADAJAAAAMAAAMAHroCQGEAAQApQgEBA3AAAAMAkAAAAwAAAwAeoCCBBZbqrprm4CGgwIAA",
  "AAyAAAADAIRiAAEABkQBwXPBiQAAABRpc3BlAAAAAAAAAEAAAABAAAAAKGNsYXAAAABAAAAA",
  "AQAAABgAAAABAAAAAAAAAAL////YAAAAAgAAABBwaXhpAAAAAAMICAgAAAAXaXBtYQAAAAAA",
  "AAABAAEEgQIEgwAAAOxtZGF0AAAA4CgBrwYyHQP3UIkg8L+1BP//9lT/ZfyXWrNbDil/Q5oy",
  "P8qqP//xkF579GPHpIzClnBqO8xcSZGgh8mJpQ/7mZ/DvIGuWi8W7LmCTGq+5XWfAfyTzWt4",
  "h6UrvvSqFmYqz8JBKEQ3kbflGUBc1UsoElApet3/3M8lRxGySFPDvIGuWi8W7L2CTGq+5XWf",
  "AfyTIuh4h6UrvvSqHmYqz8JBKEQ3kbmhP0ET6uwFMdbwkn7MxPcBDA1Nw9sWwNctF4t2YsEm",
  "NV9yus+A/kk5cdCQl2Zv5jPS20oRMp1I7WU2S6di",
].join("");

function heicFile(type: string): File {
  const bytes = Uint8Array.from(atob(RED_BLUE_HEIC), (c) => c.charCodeAt(0));
  return new File([bytes], "IMG_0001.HEIC", { type });
}

function pixelAt(image: HTMLImageElement, x: number, y: number): number[] {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0);
  return [...context.getImageData(x, y, 1, 1).data.slice(0, 3)];
}

describe("createImageUrl", () => {
  it("gives a HEIC photo a copy that the browser can show", async () => {
    const file = heicFile("image/heic");
    const image = await loadImage(await createImageUrl(file));
    expect([image.width, image.height]).toEqual([64, 24]);
    const [r1, , b1] = pixelAt(image, 8, 12);
    const [r2, , b2] = pixelAt(image, 56, 12);
    expect(r1).toBeGreaterThan(200);
    expect(b1).toBeLessThan(60);
    expect(r2).toBeLessThan(60);
    expect(b2).toBeGreaterThan(200);
  });

  it("decodes a HEIC file that has no MIME type", async () => {
    const image = await loadImage(await createImageUrl(heicFile("")));
    expect(image.width).toBe(64);
  });

  it("keeps the original file for types the browser can show", async () => {
    const canvas = new OffscreenCanvas(4, 4);
    canvas.getContext("2d")!.fillRect(0, 0, 4, 4);
    const blob = await canvas.convertToBlob({ type: "image/png" });
    const file = new File([blob], "dot.png", { type: "image/png" });
    const url = await createImageUrl(file);
    expect(await (await fetch(url)).arrayBuffer()).toEqual(
      await file.arrayBuffer()
    );
  });
});
