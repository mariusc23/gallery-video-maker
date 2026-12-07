import type { PlayerRef } from "@remotion/player";

import { Player } from "@remotion/player";
import { createRef } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { useGalleryStore } from "@/store/useGalleryStore";
import { makeSlide } from "@/test/fixtures";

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
