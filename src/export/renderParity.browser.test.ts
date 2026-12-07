import { beforeAll, describe, expect, it } from "vitest";

import type {
  AudioTrack,
  Photo,
  ProjectSettings,
  Slide,
  SlotCropConfig,
} from "@/types";

import { makeAudioTrack } from "@/test/fixtures";
import {
  comparePixels,
  exportPixels,
  luminanceSpread,
  makeTestPhoto,
  previewPixels,
  type ScenePixels,
} from "@/test/renderParity";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

const LANDSCAPE: ScenePixels = { height: 180, width: 320 };
const VERTICAL: ScenePixels = { height: 320, width: 180 };

let photos: Record<string, Photo>;

beforeAll(async () => {
  photos = {
    portrait: await makeTestPhoto("portrait", 300, 480),
    square: await makeTestPhoto("square", 400, 400),
    wide: await makeTestPhoto("wide", 640, 360),
  };
});

interface ParityCase {
  audioTracks?: AudioTrack[];
  frame?: number;
  name: string;
  settings?: Partial<ProjectSettings>;
  size?: ScenePixels;
  slide: Slide;
}

const cover = (crop: Partial<SlotCropConfig> = {}): SlotCropConfig => ({
  objectFit: "cover",
  offsetX: 0,
  offsetY: 0,
  ...crop,
});

const slide = (
  layoutId: string,
  photoIds: string[],
  slotCrops: SlotCropConfig[],
  extra: Partial<Slide> = {}
): Slide => ({
  duration: 90,
  id: "s",
  layoutId,
  photoIds,
  slotCrops,
  transition: { duration: 15, type: "fade" },
  ...extra,
});

const CASES: ParityCase[] = [
  {
    name: "a cover crop moved off center",
    slide: slide("single", ["portrait"], [cover({ offsetY: -0.7 })]),
  },
  {
    name: "a contain fit on a colored background",
    settings: { backgroundColor: "#334155" },
    slide: slide("single", ["portrait"], [cover({ objectFit: "contain" })]),
  },
  {
    name: "a three-photo collage with different crops",
    slide: slide(
      "grid-3-left",
      ["wide", "portrait", "square"],
      [cover({ offsetX: 0.8 }), cover({ offsetY: 0.5 }), cover()]
    ),
  },
  {
    frame: 45,
    name: "Ken Burns motion halfway through the slide",
    slide: slide(
      "single",
      ["wide"],
      [
        cover({
          motion: {
            end: { offsetX: 0.6, offsetY: -0.4, scale: 1.6 },
            start: { offsetX: -0.5, offsetY: 0, scale: 1 },
          },
        }),
      ]
    ),
  },
  {
    name: "a still zoom without motion",
    slide: slide(
      "split-horizontal",
      ["wide", "portrait"],
      [
        cover({ offsetX: 0.6, offsetY: -0.4, scale: 1.8 }),
        cover({ scale: 1.3 }),
      ]
    ),
  },
  {
    name: "a vertical frame",
    settings: { aspectRatio: "9:16" },
    size: VERTICAL,
    slide: slide("single", ["wide"], [cover({ offsetX: 0.9 })]),
  },
  {
    name: "a caption on a slide with its own background",
    slide: slide("single", ["square"], [cover({ objectFit: "contain" })], {
      backgroundColor: "#7c3aed",
      caption: { position: "bottom", text: "Summer at the lake" },
    }),
  },
  {
    name: "a title over a collage",
    slide: slide("split-horizontal", ["wide", "portrait"], [cover(), cover()], {
      caption: {
        emphasis: "title",
        position: "center",
        subtitle: "Lisbon",
        text: "Saturday, July 4",
      },
    }),
  },
  {
    name: "a title on a blurred collage",
    slide: slide("split-horizontal", ["wide", "portrait"], [cover(), cover()], {
      blurred: true,
      caption: { emphasis: "title", position: "center", text: "Day one" },
    }),
  },
  {
    name: "a collage with gaps and round corners",
    settings: {
      backgroundColor: "#f8fafc",
      collageGap: 0.04,
      cornerRadius: 0.06,
    },
    slide: slide(
      "grid-4",
      ["wide", "portrait", "square", "wide"],
      [cover(), cover({ offsetY: 0.3 }), cover(), cover({ offsetX: -1 })]
    ),
  },
  {
    name: "a blurred backdrop behind fitted photos",
    settings: { backdrop: "blur" },
    slide: slide(
      "split-horizontal",
      ["wide", "portrait"],
      [cover({ objectFit: "contain" }), cover({ objectFit: "contain" })]
    ),
  },
  {
    audioTracks: [makeAudioTrack("music", 10, { beats: [1.5] })],
    frame: 45,
    name: "the pulse on a beat",
    settings: { beatPulse: 0.08 },
    slide: slide("single", ["square"], [cover()]),
  },
];

describe("preview and export render the same pixels", () => {
  it.each(CASES)("$name", async (testCase) => {
    const scene = {
      audioTracks: testCase.audioTracks,
      frame: testCase.frame ?? 45,
      photos,
      settings: { ...DEFAULT_PROJECT_SETTINGS, ...testCase.settings },
      size: testCase.size ?? LANDSCAPE,
      slide: testCase.slide,
    };
    const preview = await previewPixels(scene);
    const exported = await exportPixels(scene);
    expect(luminanceSpread(exported)).toBeGreaterThan(10);
    const difference = comparePixels(preview, exported);
    expect(difference.differentPixels).toBeLessThan(0.01);
    expect(difference.meanDifference).toBeLessThan(4);
  });
});

describe("the pixel comparison", () => {
  it("finds a crop that one renderer mirrors", async () => {
    const scene = {
      frame: 45,
      photos,
      settings: DEFAULT_PROJECT_SETTINGS,
      size: LANDSCAPE,
    };
    const preview = await previewPixels({
      ...scene,
      slide: slide("single", ["portrait"], [cover({ offsetY: -0.7 })]),
    });
    const mirrored = await exportPixels({
      ...scene,
      slide: slide("single", ["portrait"], [cover({ offsetY: 0.7 })]),
    });
    expect(comparePixels(preview, mirrored).differentPixels).toBeGreaterThan(
      0.2
    );
  });
});

describe("a still zoom", () => {
  it("changes the frame", async () => {
    const scene = {
      frame: 45,
      photos,
      settings: DEFAULT_PROJECT_SETTINGS,
      size: LANDSCAPE,
    };
    const plain = await exportPixels({
      ...scene,
      slide: slide("single", ["wide"], [cover({ offsetX: 0.6 })]),
    });
    const zoomed = await exportPixels({
      ...scene,
      slide: slide("single", ["wide"], [cover({ offsetX: 0.6, scale: 1.8 })]),
    });
    expect(comparePixels(plain, zoomed).differentPixels).toBeGreaterThan(0.2);
  });
});

describe("the new looks change the frame", () => {
  const fitted = cover({ objectFit: "contain" });
  it.each([
    { crop: fitted, look: { backdrop: "blur" as const } },
    { crop: cover(), look: { collageGap: 0.04 } },
    { crop: cover(), look: { cornerRadius: 0.1 } },
  ])("$look", async ({ crop, look }) => {
    const scene = {
      frame: 45,
      photos,
      size: LANDSCAPE,
      slide: slide("split-horizontal", ["wide", "portrait"], [crop, crop]),
    };
    const plain = await exportPixels({
      ...scene,
      settings: DEFAULT_PROJECT_SETTINGS,
    });
    const styled = await exportPixels({
      ...scene,
      settings: { ...DEFAULT_PROJECT_SETTINGS, ...look },
    });
    expect(comparePixels(plain, styled).differentPixels).toBeGreaterThan(0.002);
  });
});
