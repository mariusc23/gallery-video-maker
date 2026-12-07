import { describe, expect, it } from "vitest";

import { makePhoto } from "@/test/fixtures";

import { ALL_MEDIA, filterMedia } from "./mediaFilter";

const video = (id: string) => ({
  ...makePhoto(id),
  kind: "video" as const,
  video: {
    audioChannels: 0,
    audioSampleRate: 0,
    duration: 3,
    frameRate: 30,
    hasAudio: false,
    startTime: 0,
  },
});
const named = (id: string, name: string, takenAt?: number) => ({
  ...makePhoto(id),
  file: new File([""], name),
  takenAt,
});
const ids = (photos: { id: string }[]) => photos.map((photo) => photo.id);

describe("filterMedia", () => {
  const media = [
    named("a", "IMG_10.jpg", 300),
    video("v"),
    named("b", "IMG_9.jpg"),
  ];

  it("keeps everything in the order it was added by default", () => {
    expect(ids(filterMedia(media, ALL_MEDIA, new Set()))).toEqual([
      "a",
      "v",
      "b",
    ]);
  });

  it("keeps only the media that no slide uses", () => {
    const query = { ...ALL_MEDIA, filter: "unused" as const };
    expect(ids(filterMedia(media, query, new Set(["a"])))).toEqual(["v", "b"]);
  });

  it("splits photos from videos", () => {
    expect(
      ids(filterMedia(media, { ...ALL_MEDIA, filter: "videos" }, new Set()))
    ).toEqual(["v"]);
    expect(
      ids(filterMedia(media, { ...ALL_MEDIA, filter: "photos" }, new Set()))
    ).toEqual(["a", "b"]);
  });

  it("finds media by part of the file name, in any case", () => {
    expect(
      ids(filterMedia(media, { ...ALL_MEDIA, search: " img_9 " }, new Set()))
    ).toEqual(["b"]);
  });

  it("sorts names with numbers in number order", () => {
    const query = {
      ...ALL_MEDIA,
      filter: "photos" as const,
      sort: "name" as const,
    };
    expect(ids(filterMedia(media, query, new Set()))).toEqual(["b", "a"]);
  });

  it("sorts by the date taken and puts undated media last", () => {
    const dated = [
      named("late", "c", 500),
      named("none", "d"),
      named("early", "e", 100),
    ];
    const query = { ...ALL_MEDIA, sort: "taken" as const };
    expect(ids(filterMedia(dated, query, new Set()))).toEqual([
      "early",
      "late",
      "none",
    ]);
  });

  it("does not reorder the list it was given", () => {
    const list = [...media];
    filterMedia(list, { ...ALL_MEDIA, sort: "name" }, new Set());
    expect(ids(list)).toEqual(["a", "v", "b"]);
  });
});
