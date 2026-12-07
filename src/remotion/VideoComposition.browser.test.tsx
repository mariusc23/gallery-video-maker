import type { PlayerRef } from "@remotion/player";

import { Player } from "@remotion/player";
import { createRef } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { useGalleryStore } from "@/store/useGalleryStore";
import { makePhoto, makeSlide } from "@/test/fixtures";

import { VideoComposition } from "./VideoComposition";

const SLIDE_COUNT = 3000;
const SLIDE_FRAMES = 90;

let unmount = () => {};

afterEach(() => {
  unmount();
  useGalleryStore.setState({ photos: {}, slides: [] });
});

function shownSlideColors(host: HTMLElement): string[] {
  const colors = new Set<string>();
  for (const element of host.querySelectorAll<HTMLElement>("div")) {
    if (element.style.backgroundColor.endsWith(", 7)")) {
      colors.add(element.style.backgroundColor);
    }
  }
  return [...colors];
}

function slideColor(index: number): string {
  return `rgb(${index % 256}, ${Math.floor(index / 256)}, 7)`;
}

it("mounts only the slides near the current frame of a long video", async () => {
  useGalleryStore.setState({
    slides: Array.from({ length: SLIDE_COUNT }, (_, index) => ({
      ...makeSlide(`s${index}`, ["missing"]),
      backgroundColor: slideColor(index),
      duration: SLIDE_FRAMES,
    })),
  });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  unmount = () => {
    root.unmount();
    host.remove();
  };
  const player = createRef<PlayerRef>();
  root.render(
    <Player
      component={VideoComposition}
      compositionHeight={90}
      compositionWidth={160}
      durationInFrames={SLIDE_COUNT * SLIDE_FRAMES}
      fps={30}
      ref={player}
    />
  );

  await expect.poll(() => player.current).not.toBeNull();
  player.current?.seekTo(1500 * SLIDE_FRAMES + 10);
  await expect.poll(() => shownSlideColors(host)).toEqual([slideColor(1500)]);

  player.current?.seekTo(1501 * SLIDE_FRAMES - 10);
  await expect
    .poll(() => shownSlideColors(host))
    .toEqual([slideColor(1500), slideColor(1501)]);
});

it("shows a large photo from a copy sized for its slot", async () => {
  const canvas = new OffscreenCanvas(2400, 1800);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#2563eb";
  context.fillRect(0, 0, 2400, 1800);
  const blob = await canvas.convertToBlob({ type: "image/jpeg" });
  const photo = {
    ...makePhoto("big", 2400 / 1800),
    file: new File([blob], "big.jpg", { type: "image/jpeg" }),
    height: 1800,
    url: URL.createObjectURL(blob),
    width: 2400,
  };
  useGalleryStore.setState({
    photos: { big: photo },
    slides: [makeSlide("s", ["big"])],
  });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  unmount = () => {
    root.unmount();
    host.remove();
  };
  root.render(
    <Player
      component={VideoComposition}
      compositionHeight={180}
      compositionWidth={320}
      durationInFrames={90}
      fps={30}
    />
  );

  const shownImage = () => host.querySelector("img");
  await expect
    .poll(() => {
      const image = shownImage();
      return image?.src !== photo.url && image?.complete
        ? image.naturalWidth
        : null;
    })
    .toBe(384);
});
