import { describe, expect, it } from "vitest";

import type { Photo, Slide } from "@/types";

import { COLLAGE_LAYOUTS, layoutsForAspect } from "@/data/layouts";
import { makePhoto, makeVideo } from "@/test/fixtures";

import {
  arrangeByDate,
  type ArrangeContext,
  captureOrder,
  DEFAULT_ARRANGE_OPTIONS,
  formatDayTitle,
  splitByGap,
} from "./arrangeByDate";
import { getInitialSlotCrop, slotAspectRatio } from "./cropUtils";
import { PLAIN_SLOTS } from "./slotBoxes";

const JULY_4 = Date.UTC(2026, 6, 4, 10);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NO_TITLES = { ...DEFAULT_ARRANGE_OPTIONS, titlePerDay: false };

function context(aspectRatio: ArrangeContext["aspectRatio"] = "16:9") {
  let next = 0;
  return {
    aspectRatio,
    createId: () => `s${next++}`,
    locale: "en-US",
    look: PLAIN_SLOTS,
    timeZone: "UTC",
  };
}

function landscape(id: string, takenAt?: number): Photo {
  return { ...makePhoto(id, 3 / 2), takenAt };
}

function portrait(id: string, takenAt?: number): Photo {
  return { ...makePhoto(id, 2 / 3), takenAt };
}

function shape(slides: Slide[]) {
  return slides.map((slide) =>
    slide.layoutId === "title" ? slide.caption?.text : slide.photoIds
  );
}

describe("captureOrder", () => {
  it("sorts by capture time and keeps photos without one near their neighbors", () => {
    const photos = [
      landscape("late", JULY_4 + HOUR),
      landscape("unknown"),
      landscape("early", JULY_4),
    ];
    expect(captureOrder(photos).map((item) => item.photo.id)).toEqual([
      "early",
      "late",
      "unknown",
    ]);
  });

  it("keeps the import order when no photo has a time", () => {
    const photos = [landscape("b"), landscape("a")];
    expect(captureOrder(photos).map((item) => item.photo.id)).toEqual([
      "b",
      "a",
    ]);
  });
});

describe("splitByGap", () => {
  it("starts a new group after a long gap", () => {
    const items = [0, 1, 5, 6].map((hours) => ({
      photo: landscape(`p${hours}`),
      time: JULY_4 + hours * HOUR,
    }));
    expect(
      splitByGap(items, 3 * HOUR).map((group) => group.map((i) => i.time))
    ).toEqual([
      [JULY_4, JULY_4 + HOUR],
      [JULY_4 + 5 * HOUR, JULY_4 + 6 * HOUR],
    ]);
  });
});

describe("arrangeByDate", () => {
  it("puts portrait photos of one moment side by side", () => {
    const slides = arrangeByDate(
      [portrait("a", JULY_4), portrait("b", JULY_4 + 20_000)],
      NO_TITLES,
      context()
    );
    expect(shape(slides)).toEqual([["a", "b"]]);
    expect(slides[0].layoutId).not.toBe("single");
  });

  it("gives landscape photos taken minutes apart their own slides", () => {
    const slides = arrangeByDate(
      [landscape("a", JULY_4), landscape("b", JULY_4 + 10 * MINUTE)],
      NO_TITLES,
      context()
    );
    expect(shape(slides)).toEqual([["a"], ["b"]]);
  });

  it("stacks landscape photos in a portrait frame", () => {
    const slides = arrangeByDate(
      [landscape("a", JULY_4), landscape("b", JULY_4 + 5_000)],
      NO_TITLES,
      context("9:16")
    );
    expect(shape(slides)).toEqual([["a", "b"]]);
    const layoutIds = layoutsForAspect("9:16").map((layout) => layout.id);
    expect(layoutIds).toContain(slides[0].layoutId);
  });

  it("gives videos their own slide inside a moment", () => {
    const clip = { ...makeVideo("clip", 4), takenAt: JULY_4 + 10_000 };
    const slides = arrangeByDate(
      [
        portrait("a", JULY_4),
        clip,
        portrait("b", JULY_4 + 20_000),
        portrait("c", JULY_4 + 30_000),
      ],
      NO_TITLES,
      context()
    );
    expect(shape(slides)).toEqual([["a"], ["clip"], ["b", "c"]]);
  });

  it("puts no more photos on a slide than allowed", () => {
    const photos = Array.from({ length: 6 }, (_, i) =>
      landscape(`p${i}`, JULY_4 + i * 1000)
    );
    const slides = arrangeByDate(
      photos,
      { ...NO_TITLES, maxPerCollage: 3 },
      context()
    );
    expect(slides.every((slide) => slide.photoIds.length <= 3)).toBe(true);
    expect(slides.flatMap((slide) => slide.photoIds)).toEqual(
      photos.map((photo) => photo.id)
    );
  });

  it("crops each slot around the faces", () => {
    const photo = {
      ...portrait("a", JULY_4),
      faces: [{ height: 0.1, width: 0.2, x: 0.4, y: 0.05 }],
    };
    const [slide] = arrangeByDate([photo], NO_TITLES, context());
    const layout = COLLAGE_LAYOUTS.find((l) => l.id === slide.layoutId)!;
    expect(slide.slotCrops).toEqual([
      getInitialSlotCrop(photo, slotAspectRatio(layout.slots[0], 16 / 9)),
    ]);
    expect(slide.slotCrops?.[0].offsetY).toBeLessThan(0);
  });

  it("crops for the slot shape with the gap between photos", () => {
    const look = { collageGap: 0.06, cornerRadius: 0 };
    const photo = {
      ...portrait("a", JULY_4),
      faces: [{ height: 0.1, width: 0.2, x: 0.4, y: 0.3 }],
    };
    const [slide] = arrangeByDate([photo], NO_TITLES, {
      ...context(),
      look,
    });
    const layout = COLLAGE_LAYOUTS.find((l) => l.id === slide.layoutId)!;
    expect(slide.slotCrops).toEqual([
      getInitialSlotCrop(photo, slotAspectRatio(layout.slots[0], 16 / 9, look)),
    ]);
    expect(slide.slotCrops).not.toEqual(
      arrangeByDate([photo], NO_TITLES, context())[0].slotCrops
    );
  });

  it("adds a title slide for each day", () => {
    const slides = arrangeByDate(
      [landscape("sat", JULY_4), landscape("sun", JULY_4 + 24 * HOUR)],
      DEFAULT_ARRANGE_OPTIONS,
      context()
    );
    expect(shape(slides)).toEqual([
      "Saturday, July 4",
      ["sat"],
      "Sunday, July 5",
      ["sun"],
    ]);
    expect(slides[0]).toMatchObject({
      caption: { position: "center", text: "Saturday, July 4" },
      layoutId: "title",
      photoIds: [],
    });
  });

  it("puts each day title over the first photo slide of the day when asked", () => {
    const slides = arrangeByDate(
      [
        landscape("sat", JULY_4),
        landscape("sat2", JULY_4 + 5 * MINUTE),
        landscape("sun", JULY_4 + 24 * HOUR),
      ],
      { ...DEFAULT_ARRANGE_OPTIONS, titlePlacement: "overlay" },
      context()
    );
    expect(shape(slides)).toEqual([["sat"], ["sat2"], ["sun"]]);
    expect(slides.map((slide) => slide.caption)).toEqual([
      { emphasis: "title", position: "center", text: "Saturday, July 4" },
      undefined,
      { emphasis: "title", position: "center", text: "Sunday, July 5" },
    ]);
  });

  it("puts each day title on a blurred copy of the day's first slide when asked", () => {
    const slides = arrangeByDate(
      [landscape("sat", JULY_4), landscape("sun", JULY_4 + 24 * HOUR)],
      { ...DEFAULT_ARRANGE_OPTIONS, titlePlacement: "blurred" },
      context()
    );
    expect(shape(slides)).toEqual([["sat"], ["sat"], ["sun"], ["sun"]]);
    expect(slides[0]).toMatchObject({
      blurred: true,
      caption: { emphasis: "title", text: "Saturday, July 4" },
      layoutId: slides[1].layoutId,
      slotCrops: slides[1].slotCrops,
    });
    expect(slides[1].blurred).toBeUndefined();
    expect(slides[1].caption).toBeUndefined();
  });

  it("gives a plain title slide to a day that starts with a video", () => {
    const slides = arrangeByDate(
      [{ ...makeVideo("clip", 4), takenAt: JULY_4 }],
      { ...DEFAULT_ARRANGE_OPTIONS, titlePlacement: "blurred" },
      context()
    );
    expect(shape(slides)).toEqual(["Saturday, July 4", ["clip"]]);
  });

  it("adds no title in the middle of an event that runs past midnight", () => {
    const evening = Date.UTC(2026, 6, 4, 23);
    const slides = arrangeByDate(
      [landscape("a", evening), landscape("b", evening + 2 * HOUR)],
      DEFAULT_ARRANGE_OPTIONS,
      context()
    );
    expect(shape(slides)).toEqual(["Saturday, July 4", ["a"], ["b"]]);
  });
});

describe("arrangeByDate with places", () => {
  const LISBON = { latitude: 38.7, longitude: -9.1 };
  const SINTRA = { latitude: 38.8, longitude: -9.4 };
  const MADRID = { latitude: 40.4, longitude: -3.7 };
  const placeAt = ({
    latitude,
    longitude,
  }: {
    latitude: number;
    longitude: number;
  }) => {
    if (latitude === MADRID.latitude) return { country: "ES", name: "Madrid" };
    if (longitude === SINTRA.longitude)
      return { country: "PT", name: "Sintra" };
    if (longitude === LISBON.longitude)
      return { country: "PT", name: "Lisbon" };
    return undefined;
  };
  const at = (
    id: string,
    takenAt: number,
    location?: typeof LISBON
  ): Photo => ({
    ...landscape(id, takenAt),
    location,
  });
  const titles = (slides: Slide[]) =>
    slides
      .filter((slide) => slide.layoutId === "title")
      .map((slide) => [slide.caption?.text, slide.caption?.subtitle]);

  it("names the place of the day under the day title", () => {
    const slides = arrangeByDate(
      [at("a", JULY_4, LISBON), at("b", JULY_4 + MINUTE, LISBON)],
      { ...DEFAULT_ARRANGE_OPTIONS, titlePerPlace: true },
      { ...context(), placeAt }
    );
    expect(titles(slides)).toEqual([["Saturday, July 4", "Lisbon"]]);
  });

  it("adds a title when the place changes during the day", () => {
    const slides = arrangeByDate(
      [at("a", JULY_4, LISBON), at("b", JULY_4 + 4 * HOUR, SINTRA)],
      { ...DEFAULT_ARRANGE_OPTIONS, titlePerPlace: true },
      { ...context(), placeAt }
    );
    expect(titles(slides)).toEqual([
      ["Saturday, July 4", "Lisbon"],
      ["Sintra", undefined],
    ]);
  });

  it("adds no title for a new event at the same place", () => {
    const slides = arrangeByDate(
      [at("a", JULY_4, LISBON), at("b", JULY_4 + 4 * HOUR, LISBON)],
      { ...NO_TITLES, titlePerPlace: true },
      { ...context(), placeAt }
    );
    expect(titles(slides)).toEqual([["Lisbon", undefined]]);
  });

  it("names countries when the photos were taken in more than one", () => {
    const slides = arrangeByDate(
      [at("a", JULY_4, LISBON), at("b", JULY_4 + 30 * HOUR, MADRID)],
      { ...NO_TITLES, titlePerPlace: true },
      { ...context(), placeAt }
    );
    expect(titles(slides)).toEqual([
      ["Lisbon, Portugal", undefined],
      ["Madrid, Spain", undefined],
    ]);
  });

  it("uses the place of most photos of an event", () => {
    const slides = arrangeByDate(
      [
        at("a", JULY_4, SINTRA),
        at("b", JULY_4 + 10 * MINUTE, LISBON),
        at("c", JULY_4 + 20 * MINUTE, LISBON),
        at("d", JULY_4 + 30 * MINUTE),
      ],
      { ...NO_TITLES, titlePerPlace: true },
      { ...context(), placeAt }
    );
    expect(titles(slides)).toEqual([["Lisbon", undefined]]);
  });
});

describe("formatDayTitle", () => {
  it("adds the year when asked", () => {
    expect(
      formatDayTitle(JULY_4, {
        locale: "en-US",
        timeZone: "UTC",
        withYear: true,
      })
    ).toBe("Saturday, July 4, 2026");
  });
});
