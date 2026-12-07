import { describe, expect, it } from "vitest";

import type { Photo } from "@/types";

import { findTheme } from "@/data/themes";
import { makeAudioTrack, makePhoto, makeVideo } from "@/test/fixtures";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import { chooseDraftPhotos, type DraftChoices, planDraft } from "./draft";

const JULY_4 = Date.UTC(2026, 6, 4, 10);
const HOUR = 60 * 60 * 1000;

const photo = (id: string, extra: Partial<Photo> = {}): Photo => ({
  ...makePhoto(id),
  sharpness: 100,
  ...extra,
});

const CHOICES: DraftChoices = {
  aspectRatio: "16:9",
  dropBlurry: true,
  dropDuplicates: true,
  themeId: "classic",
  titles: "day",
};

describe("chooseDraftPhotos", () => {
  it("keeps the sharpest of near-duplicates", () => {
    const photos = [
      photo("a", { hash: "ffff0000ffff0000", sharpness: 50 }),
      photo("b", { hash: "ffff0000ffff0001", sharpness: 90 }),
      photo("c", { hash: "0000ffff0000ffff" }),
    ];
    const result = chooseDraftPhotos(photos, CHOICES);
    expect(result.kept.map((p) => p.id)).toEqual(["b", "c"]);
    expect(result.duplicates.map((p) => p.id)).toEqual(["a"]);
  });

  it("leaves out photos far less sharp than the rest", () => {
    const photos = ["a", "b", "c", "d", "e"].map((id) => photo(id));
    photos.push(photo("soft", { sharpness: 10 }));
    const result = chooseDraftPhotos(photos, CHOICES);
    expect(result.blurry.map((p) => p.id)).toEqual(["soft"]);
  });

  it("judges sharpness only with enough photos to compare", () => {
    const photos = [photo("a"), photo("soft", { sharpness: 1 })];
    expect(chooseDraftPhotos(photos, CHOICES).blurry).toEqual([]);
  });

  it("never leaves out videos for sharpness", () => {
    const photos = ["a", "b", "c", "d", "e"].map((id) => photo(id));
    photos.push({ ...makeVideo("v", 3), sharpness: 1 });
    expect(chooseDraftPhotos(photos, CHOICES).kept).toHaveLength(6);
  });

  it("keeps everything when the choices are off", () => {
    const photos = [
      photo("a", { hash: "ffff0000ffff0000" }),
      photo("b", { hash: "ffff0000ffff0000" }),
    ];
    const result = chooseDraftPhotos(photos, {
      dropBlurry: false,
      dropDuplicates: false,
    });
    expect(result.kept).toHaveLength(2);
  });
});

describe("planDraft", () => {
  const photos = [
    photo("a", { takenAt: JULY_4 + HOUR }),
    photo("b", { takenAt: JULY_4 }),
    photo("c", { takenAt: JULY_4 + 30 * HOUR }),
  ];
  const input = (choices: Partial<DraftChoices> = {}) => {
    let next = 0;
    return {
      audioTracks: [],
      choices: { ...CHOICES, ...choices },
      createId: () => `s${next++}`,
      locale: "en-US",
      photos,
      settings: DEFAULT_PROJECT_SETTINGS,
      theme: findTheme(choices.themeId ?? "classic")!,
      timeZone: "UTC",
    };
  };

  it("orders photos by capture time with a title per day", () => {
    const { slides } = planDraft(input());
    expect(
      slides.map((slide) => slide.caption?.text ?? slide.photoIds.join())
    ).toEqual(["Saturday, July 4", "b", "a", "Sunday, July 5", "c"]);
  });

  it("applies the theme to the slides and the project", () => {
    const { settings, slides } = planDraft(input({ themeId: "calm" }));
    expect(settings.themeId).toBe("calm");
    expect(slides.every((slide) => slide.duration === 150)).toBe(true);
  });

  it("uses the chosen frame", () => {
    expect(planDraft(input({ aspectRatio: "9:16" })).settings.aspectRatio).toBe(
      "9:16"
    );
  });

  it("fits the slides to the beats for a theme that counts beats", () => {
    const track = makeAudioTrack("m", 60, {
      beats: Array.from({ length: 100 }, (_, i) => i * 0.5),
    });
    const { slides } = planDraft({
      ...input({ themeId: "energetic" }),
      audioTracks: [track],
    });
    expect(slides.every((slide) => slide.duration % 15 === 0)).toBe(true);
  });

  it("uses the chosen slide length in place of the theme's", () => {
    const { slides } = planDraft(input({ pace: { slideDuration: 45 } }));
    const photoSlides = slides.filter((slide) => !slide.caption);
    expect(photoSlides.every((slide) => slide.duration === 45)).toBe(true);
  });

  it("keeps a fade to at most half of a short slide", () => {
    const { slides } = planDraft(
      input({ pace: { slideDuration: 30 }, themeId: "calm" })
    );
    expect(slides.every((slide) => slide.transition.duration === 15)).toBe(
      true
    );
  });

  it("uses the chosen number of beats per slide", () => {
    const track = makeAudioTrack("m", 60, {
      beats: Array.from({ length: 100 }, (_, i) => i * 0.5),
    });
    const { slides } = planDraft({
      ...input({
        pace: { beatsPerSlide: 1, slideDuration: 45 },
        themeId: "energetic",
      }),
      audioTracks: [track],
    });
    const photoSlides = slides.filter((slide) => !slide.caption);
    expect(photoSlides.every((slide) => slide.duration === 15)).toBe(true);
  });

  it("names places under the day titles when asked", () => {
    const placed = photos.map((p) => ({
      ...p,
      location: { latitude: 38.7, longitude: -9.1 },
    }));
    const { slides } = planDraft({
      ...input({ titles: "dayAndPlace" }),
      photos: placed,
      placeAt: () => ({ country: "PT", name: "Lisbon" }),
    });
    expect(slides[0].caption?.subtitle).toBe("Lisbon");
  });
});
