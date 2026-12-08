import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";

import type { Photo, Slide } from "@/types";

import { useDocumentStore } from "@/project/documentStore";

import {
  endGesture,
  type GalleryDocument,
  HISTORY_LIMIT,
  lastChange,
  mediaInHistory,
  MERGE_WINDOW_MS,
  pickDocument,
  recordChange,
  redo,
  replaceDocument,
  startGesture,
  undo,
  undoChange,
  useHistoryStore,
} from "./history";
import { useGalleryStore } from "./useGalleryStore";

const { makePhoto } = vi.hoisted(() => ({
  makePhoto: (id: string, aspectRatio = 1.5): Photo => ({
    aspectRatio,
    file: new File([id], `${id}.jpg`, { type: "image/jpeg" }),
    height: 1000,
    id,
    kind: "image",
    thumbnail: "",
    url: `blob:${id}`,
    width: Math.round(1000 * aspectRatio),
  }),
}));

vi.mock("@/utils/photoUtils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/photoUtils")>()),
  createPhotoFromFile: vi.fn(async (file: File) => {
    const id = file.name.replace(/\.jpg$/, "");
    const [, delay] = /^slow(\d+)-/.exec(id) ?? [];
    if (delay) await new Promise((r) => setTimeout(r, Number(delay)));
    if (id.startsWith("broken")) throw new Error(`${file.name} is broken`);
    return makePhoto(id);
  }),
}));

const gallery = () => useGalleryStore.getState();
const undoLabel = () => useHistoryStore.getState().undoLabel;
const redoLabel = () => useHistoryStore.getState().redoLabel;

let revokeObjectURL: MockInstance<typeof URL.revokeObjectURL>;

function currentDocument(): GalleryDocument {
  return pickDocument(gallery());
}

function expectDocument(expected: GalleryDocument): void {
  expect(gallery().slides).toBe(expected.slides);
  expect(gallery().photos).toBe(expected.photos);
  expect(gallery().audioTracks).toBe(expected.audioTracks);
  expect(gallery().settings).toBe(expected.settings);
}

function makeSlide(id: string, photoIds: string[], layoutId = "single"): Slide {
  return {
    duration: 90,
    id,
    layoutId,
    photoIds,
    slotCrops: photoIds.map(() => ({
      objectFit: "cover",
      offsetX: 0,
      offsetY: 0,
    })),
    transition: { duration: 15, type: "fade" },
  };
}

function revokedUrls(): string[] {
  return revokeObjectURL.mock.calls.map(([url]) => url);
}

function seed(): void {
  const photos: Record<string, Photo> = {};
  for (const [id, aspect] of [
    ["p1", 1.5],
    ["p2", 1.5],
    ["p3", 0.75],
    ["p4", 0.75],
    ["p5", 0.75],
    ["p6", 1.5],
  ] as const) {
    photos[id] = makePhoto(id, aspect);
  }
  replaceDocument({
    photos,
    slides: [
      makeSlide("s1", ["p1"]),
      makeSlide("s2", ["p2"]),
      makeSlide("s3", ["p3"]),
      makeSlide("s4", ["p4", ""], "split-horizontal"),
    ],
  });
  useDocumentStore.getState().markOpened(null, null);
}

beforeEach(() => {
  revokeObjectURL = vi
    .spyOn(URL, "revokeObjectURL")
    .mockImplementation(() => {});
  seed();
  revokeObjectURL.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  revokeObjectURL.mockRestore();
});

describe("recording", () => {
  it("undo restores the exact previous document and redo the next one", () => {
    const before = currentDocument();
    gallery().deleteSlides(["s2"]);
    const after = currentDocument();
    expect(undoLabel()).toBe("Delete slide");

    undo();
    expectDocument(before);
    expect(undoLabel()).toBeNull();
    expect(redoLabel()).toBe("Delete slide");

    redo();
    expectDocument(after);
    expect(undoLabel()).toBe("Delete slide");
    expect(redoLabel()).toBeNull();
  });

  it("records no step and keeps references when a change alters nothing", () => {
    const before = currentDocument();
    gallery().updateSlide("missing", { duration: 30 });
    gallery().batchUpdateSlides([], { duration: 30 });
    gallery().reorderSlides(1, 1);
    expect(undoLabel()).toBeNull();
    expectDocument(before);
  });

  it("records no step for selection or playback changes", () => {
    gallery().selectSlide("s3", false);
    gallery().selectAllSlides();
    gallery().setPlayheadFrame(40);
    gallery().clearSelection();
    expect(undoLabel()).toBeNull();
  });

  it("makes nested changes one step with the outer label", () => {
    const before = currentDocument();
    recordChange("Remove photo from slide", () => {
      gallery().updateSlotCrop("s1", 0, { offsetX: 0.5 });
      gallery().updateSlide("s1", { photoIds: [""] });
    });
    expect(undoLabel()).toBe("Remove photo from slide");

    undo();
    expectDocument(before);
    expect(undoLabel()).toBeNull();
  });

  it("records what a failed change altered before it threw", () => {
    const before = currentDocument();
    expect(() =>
      recordChange("Broken", () => {
        gallery().deleteSlides(["s1"]);
        throw new Error("boom");
      })
    ).toThrow("boom");
    expect(undoLabel()).toBe("Broken");

    undo();
    expectDocument(before);
  });

  it("clears redo when a new change is made", () => {
    gallery().deleteSlides(["s1"]);
    undo();
    gallery().updateSlide("s2", { duration: 60 });
    const after = currentDocument();
    expect(redoLabel()).toBeNull();

    redo();
    expectDocument(after);
  });

  it("does nothing when there is nothing to undo or redo", () => {
    const before = currentDocument();
    undo();
    redo();
    expectDocument(before);
  });

  it(`keeps only the last ${HISTORY_LIMIT} steps`, () => {
    const extra = 5;
    for (let i = 1; i <= HISTORY_LIMIT + extra; i++) {
      gallery().updateSlide("s1", { duration: i });
    }
    for (let i = 0; i < HISTORY_LIMIT + extra; i++) undo();
    expect(gallery().slides[0].duration).toBe(extra);
    expect(undoLabel()).toBeNull();
  });
});

describe("gestures", () => {
  it("groups every change between start and end into one step", () => {
    const before = currentDocument();
    startGesture("Change duration");
    gallery().updateSlide("s1", { duration: 60 });
    gallery().updateSlide("s1", { duration: 75 });
    gallery().updateSlide("s1", { duration: 120 });
    endGesture();
    expect(undoLabel()).toBe("Change duration");

    undo();
    expectDocument(before);
    expect(undoLabel()).toBeNull();
  });

  it("ignores undo and redo while a gesture is open", () => {
    gallery().deleteSlides(["s3"]);
    startGesture("Change duration");
    gallery().updateSlide("s1", { duration: 60 });
    const during = currentDocument();
    undo();
    redo();
    expectDocument(during);
    endGesture();
    expect(undoLabel()).toBe("Change duration");
  });

  it("records nothing for a gesture without changes", () => {
    startGesture("Change duration");
    endGesture();
    expect(undoLabel()).toBeNull();
  });

  it("ends an open gesture when another one starts", () => {
    startGesture("First");
    gallery().updateSlide("s1", { duration: 60 });
    startGesture("Second");
    gallery().updateSlide("s1", { duration: 30 });
    endGesture();

    expect(undoLabel()).toBe("Second");
    undo();
    expect(gallery().slides[0].duration).toBe(60);
    expect(undoLabel()).toBe("First");
  });
});

describe("merging", () => {
  const nudge = (duration: number, key = "duration:s1") =>
    recordChange(
      "Change duration",
      () => gallery().updateSlide("s1", { duration }),
      { mergeKey: key }
    );

  it("merges repeated changes with the same key inside the window", () => {
    vi.useFakeTimers({ now: 0 });
    const before = currentDocument();
    nudge(60);
    vi.setSystemTime(MERGE_WINDOW_MS - 1);
    nudge(75);
    vi.setSystemTime(2 * MERGE_WINDOW_MS - 2);
    nudge(105);
    const after = currentDocument();

    undo();
    expectDocument(before);
    expect(undoLabel()).toBeNull();
    redo();
    expectDocument(after);
  });

  it("starts a new step after the window", () => {
    vi.useFakeTimers({ now: 0 });
    nudge(60);
    vi.setSystemTime(MERGE_WINDOW_MS);
    nudge(75);
    undo();
    expect(gallery().slides[0].duration).toBe(60);
  });

  it("starts a new step for a different key", () => {
    vi.useFakeTimers({ now: 0 });
    nudge(60, "duration:s1");
    nudge(75, "duration:other");
    undo();
    expect(gallery().slides[0].duration).toBe(60);
  });

  it("does not merge into a step that was undone and redone", () => {
    vi.useFakeTimers({ now: 0 });
    nudge(60);
    undo();
    redo();
    nudge(75);
    undo();
    expect(gallery().slides[0].duration).toBe(60);
  });

  it("does not merge across a change without a key", () => {
    vi.useFakeTimers({ now: 0 });
    nudge(60);
    gallery().updateSlide("s2", { duration: 30 });
    nudge(75);
    undo();
    expect(gallery().slides[0].duration).toBe(60);
  });
});

describe("selection and playhead", () => {
  it("restores the selection from before the step on undo", () => {
    gallery().selectSlide("s2", false);
    gallery().deleteSlides(["s2"]);
    expect([...gallery().selectedSlideIds]).toEqual(["s3"]);

    undo();
    expect([...gallery().selectedSlideIds]).toEqual(["s2"]);
    expect(gallery().currentSlideId).toBe("s2");
  });

  it("undoes a change by its token only while it is the newest change", () => {
    gallery().updateSlide("s1", { duration: 30 });
    const first = lastChange()!;
    gallery().updateSlide("s2", { duration: 45 });
    expect(undoChange(first)).toBe(false);
    expect(gallery().slides[1].duration).toBe(45);

    const second = lastChange()!;
    expect(undoChange(second)).toBe(true);
    expect(gallery().slides[1].duration).toBe(90);
    expect(undoChange(first)).toBe(true);
    expect(gallery().slides[0].duration).toBe(90);
  });

  it("selects the next slide after a delete, or the one before at the end", () => {
    gallery().selectSlide("s4", false);
    gallery().deleteSlides(["s4"]);
    expect(gallery().currentSlideId).toBe("s3");
    gallery().deleteSlides(["s1", "s2", "s3"]);
    expect(gallery().currentSlideId).toBeNull();
    expect(gallery().selectedSlideIds.size).toBe(0);
  });

  it("duplicates slides right after themselves and selects the copies", () => {
    gallery().selectSlide("s2", false);
    const copies = gallery().duplicateSlides(["s2"]);
    expect(gallery().slides.map((slide) => slide.photoIds[0])).toEqual([
      "p1",
      "p2",
      "p2",
      "p3",
      "p4",
    ]);
    expect(gallery().slides[2].id).toBe(copies[0]);
    expect([...gallery().selectedSlideIds]).toEqual(copies);
    undo();
    expect(gallery().slides).toHaveLength(4);
  });

  it("adds a title before the first slide", () => {
    gallery().insertTitleSlide("s1", undefined, "before");
    expect(gallery().slides[0].layoutId).toBe("title");
    expect(gallery().slides[1].id).toBe("s1");
  });

  it("puts dropped media into a slot as one undo step", () => {
    gallery().placeMediaInSlot("s4", 1, "p5");
    expect(gallery().slides[3].photoIds).toEqual(["p4", "p5"]);
    gallery().placeMediaInSlot("s1", 0, "p6");
    expect(gallery().slides[0].photoIds).toEqual(["p6"]);
    undo();
    expect(gallery().slides[0].photoIds).toEqual(["p1"]);
  });

  it("restores the selection from after the step on redo", () => {
    gallery().selectSlide("s1", false);
    gallery().selectSlide("s2", true);
    gallery().batchChangeLayout(["s1", "s2"], "split-horizontal");
    const selectedAfter = [...gallery().selectedSlideIds];
    const currentAfter = gallery().currentSlideId;

    undo();
    gallery().selectSlide("s4", false);
    redo();
    expect([...gallery().selectedSlideIds]).toEqual(selectedAfter);
    expect(gallery().currentSlideId).toBe(currentAfter);
  });

  it("leaves out slides that do not exist in the restored document", () => {
    gallery().selectSlide("s1", false);
    gallery().selectSlide("ghost", true);
    gallery().updateSlide("s1", { duration: 30 });
    undo();
    expect([...gallery().selectedSlideIds]).toEqual(["s1"]);
    expect(gallery().currentSlideId).toBeNull();
  });

  it("keeps the playhead inside the restored timeline", () => {
    gallery().createSlidesFromPhotos(["p5"]);
    gallery().setPlayheadFrame(440);
    undo();
    expect(gallery().playheadFrame).toBe(4 * 90 - 1);
  });

  it("does not move a playhead that is still inside the timeline", () => {
    gallery().setPlayheadFrame(100);
    gallery().deleteSlides(["s4"]);
    undo();
    expect(gallery().playheadFrame).toBe(100);
  });
});

describe("photo memory", () => {
  it("lists removed media while undo or redo can bring them back", () => {
    gallery().removePhotos(["p1"]);
    expect(mediaInHistory().photoIds.has("p1")).toBe(true);

    replaceDocument({ photos: { p2: gallery().photos.p2 }, slides: [] });
    expect(mediaInHistory().photoIds.size).toBe(0);
  });

  it("keeps a removed photo usable while undo can bring it back", () => {
    const photo = gallery().photos.p1;
    gallery().removePhotos(["p1"]);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    undo();
    expect(gallery().photos.p1).toBe(photo);
    redo();
    gallery().updateSlide("s2", { duration: 30 });
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });

  it("releases an undone photo when its redo step is discarded", async () => {
    await gallery().addPhotos([new File(["x"], "new.jpg")]);
    undo();
    expect(revokeObjectURL).not.toHaveBeenCalled();

    gallery().updateSlide("s1", { duration: 30 });
    expect(revokedUrls()).toEqual(["blob:new"]);
  });

  it("releases a removed photo when its step leaves the history", () => {
    gallery().removePhotos(["p1"]);
    for (let i = 1; i < HISTORY_LIMIT; i++) {
      gallery().updateSlide("s2", { duration: i });
    }
    expect(revokeObjectURL).not.toHaveBeenCalled();

    gallery().updateSlide("s2", { duration: 500 });
    expect(revokedUrls()).toEqual(["blob:p1"]);
  });

  it("releases every photo the new document does not use when replaced", () => {
    gallery().removePhotos(["p1"]);
    replaceDocument({ photos: { p2: gallery().photos.p2 }, slides: [] });
    expect(revokedUrls().sort()).toEqual(
      ["blob:p1", "blob:p3", "blob:p4", "blob:p5", "blob:p6"].sort()
    );
    expect(undoLabel()).toBeNull();
    expect(redoLabel()).toBeNull();
  });

  it("keeps photos that are only in the intermediate state of a merge", () => {
    vi.useFakeTimers({ now: 0 });
    recordChange("Merge", () => gallery().removePhotos(["p6"]), {
      mergeKey: "k",
    });
    recordChange("Merge", () => gallery().removePhotos(["p5"]), {
      mergeKey: "k",
    });
    expect(revokeObjectURL).not.toHaveBeenCalled();
    undo();
    expect(gallery().photos.p5).toBeDefined();
    expect(gallery().photos.p6).toBeDefined();
  });
});

describe("adding photos", () => {
  it("records the whole upload as one step", async () => {
    const before = currentDocument();
    const { failed, photoIds } = await gallery().addPhotos([
      new File(["a"], "a.jpg"),
      new File(["b"], "b.jpg"),
    ]);
    expect(photoIds).toEqual(["a", "b"]);
    expect(failed).toEqual([]);
    expect(undoLabel()).toBe("Add photos");
    expect(gallery().uploadProgress).toBeNull();

    undo();
    expectDocument(before);
    expect(undoLabel()).toBeNull();
  });

  it("records nothing when every file is a duplicate", async () => {
    await gallery().addPhotos([new File(["p1"], "p1.jpg")]);
    expect(undoLabel()).toBeNull();
  });

  it("names the files it could not read and adds the others", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { failed, photoIds } = await gallery().addPhotos([
      new File(["a"], "a.jpg"),
      new File(["x"], "broken.jpg"),
      new File(["b"], "b.jpg"),
    ]);
    expect(photoIds).toEqual(["a", "b"]);
    expect(failed).toEqual(["broken.jpg"]);
    expect(gallery().photos.broken).toBeUndefined();
    expect(gallery().uploadProgress).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("records nothing when no file can be read", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { failed, photoIds } = await gallery().addPhotos([
      new File(["x"], "broken1.jpg"),
      new File(["y"], "broken2.jpg"),
    ]);
    expect(photoIds).toEqual([]);
    expect(failed).toEqual(["broken1.jpg", "broken2.jpg"]);
    expect(undoLabel()).toBeNull();
    expect(gallery().uploadProgress).toBeNull();
    warn.mockRestore();
  });

  it("keeps the input order when later files finish first", async () => {
    const { photoIds } = await gallery().addPhotos([
      new File(["a"], "slow30-a.jpg"),
      new File(["b"], "slow1-b.jpg"),
      new File(["c"], "slow10-c.jpg"),
    ]);
    expect(photoIds).toEqual(["slow30-a", "slow1-b", "slow10-c"]);
    expect(Object.keys(gallery().photos).slice(-3)).toEqual(photoIds);
  });

  it("counts each finished file in the upload progress", async () => {
    const progress: (null | number)[] = [];
    const unsubscribe = useGalleryStore.subscribe((state, previous) => {
      if (state.uploadProgress !== previous.uploadProgress) {
        progress.push(state.uploadProgress?.completed ?? null);
      }
    });
    await gallery().addPhotos([
      new File(["a"], "slow20-a.jpg"),
      new File(["b"], "slow1-b.jpg"),
      new File(["c"], "slow5-c.jpg"),
    ]);
    unsubscribe();
    expect(progress).toEqual([0, 1, 2, 3, null]);
  });
});

describe("saved state", () => {
  it("is unsaved only while the document differs from the saved one", () => {
    const documentStore = () => useDocumentStore.getState();
    documentStore().markSaved(currentDocument(), "trip.gallery", null);
    expect(documentStore().isDirty).toBe(false);

    gallery().deleteSlides(["s1"]);
    expect(documentStore().isDirty).toBe(true);
    undo();
    expect(documentStore().isDirty).toBe(false);
    redo();
    expect(documentStore().isDirty).toBe(true);
  });

  it("starts clean with an empty history after opening a project", () => {
    gallery().deleteSlides(["s1"]);
    replaceDocument({ photos: {}, slides: [makeSlide("x", [""])] });
    useDocumentStore.getState().markOpened("x.gallery", null);
    expect(useDocumentStore.getState().isDirty).toBe(false);
    expect(undoLabel()).toBeNull();
    undo();
    expect(gallery().slides[0].id).toBe("x");
  });
});

describe("every action round-trips", () => {
  const actions: [string, () => void, () => void][] = [
    [
      "addPhotosToSelectedSlides",
      () => gallery().selectSlide("s4", false),
      () => gallery().addPhotosToSelectedSlides(["p5"]),
    ],
    [
      "batchChangeLayout",
      () => gallery().selectSlide("s1", false),
      () => gallery().batchChangeLayout(["s1", "s2"], "split-horizontal"),
    ],
    [
      "batchUpdateSlides",
      () => {},
      () => gallery().batchUpdateSlides(["s1", "s3"], { duration: 60 }),
    ],
    [
      "createSlidesAutoLayout",
      () => {},
      () => gallery().createSlidesAutoLayout(["p5", "p6", "p3"]),
    ],
    [
      "createSlidesFromPhotos",
      () => {},
      () => gallery().createSlidesFromPhotos(["p5", "p6"], "split-horizontal"),
    ],
    [
      "deleteSlides",
      () => gallery().selectSlide("s3", false),
      () => gallery().deleteSlides(["s1", "s3"]),
    ],
    ["removePhotos", () => {}, () => gallery().removePhotos(["p1", "p4"])],
    [
      "reorderSelectedSlides",
      () => {
        gallery().selectSlide("s1", false);
        gallery().selectSlide("s3", true);
      },
      () => gallery().reorderSelectedSlides(4),
    ],
    ["reorderSlides", () => {}, () => gallery().reorderSlides(0, 2)],
    [
      "updateSlide",
      () => {},
      () =>
        gallery().updateSlide("s2", {
          layoutId: "split-horizontal",
          photoIds: ["p2", ""],
        }),
    ],
    [
      "updateSlotCrop",
      () => {},
      () => gallery().updateSlotCrop("s2", 0, { offsetX: 0.5 }),
    ],
  ];

  it.each(actions)("%s", (_name, prepare, act) => {
    prepare();
    const before = currentDocument();
    act();
    const after = currentDocument();
    expect(after).not.toEqual(before);
    expect(undoLabel()).not.toBeNull();

    undo();
    expectDocument(before);
    expect(undoLabel()).toBeNull();

    redo();
    expectDocument(after);
    expect(redoLabel()).toBeNull();
  });
});

describe("random sequences", () => {
  function random(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it.each([1, 2, 3, 4, 5, 6, 7, 8])(
    "undo and redo follow the timeline for seed %i",
    (seedValue) => {
      const next = random(seedValue);
      const pick = <T>(items: T[]): T =>
        items[Math.floor(next() * items.length)];
      const slideIds = () => gallery().slides.map((slide) => slide.id);
      const photoIds = () => Object.keys(gallery().photos);

      const timeline: GalleryDocument[] = [currentDocument()];
      let position = 0;
      const sameAsTimeline = () => {
        const expected = timeline[position];
        return (
          gallery().slides === expected.slides &&
          gallery().photos === expected.photos
        );
      };

      const operations: (() => void)[] = [
        () => slideIds().length && gallery().deleteSlides([pick(slideIds())]),
        () =>
          slideIds().length &&
          gallery().reorderSlides(
            Math.floor(next() * slideIds().length),
            Math.floor(next() * slideIds().length)
          ),
        () =>
          slideIds().length &&
          gallery().updateSlide(pick(slideIds()), {
            duration: 30 * (1 + Math.floor(next() * 5)),
          }),
        () =>
          slideIds().length &&
          gallery().updateSlotCrop(pick(slideIds()), 0, {
            offsetX: Math.round(next() * 10) / 10,
          }),
        () =>
          photoIds().length &&
          gallery().createSlidesFromPhotos([pick(photoIds())]),
        () =>
          slideIds().length > 1 &&
          gallery().batchChangeLayout(
            [pick(slideIds()), pick(slideIds())],
            pick(["single", "split-horizontal", "grid-3-left"])
          ),
        () =>
          photoIds().length > 2 && gallery().removePhotos([pick(photoIds())]),
        () =>
          slideIds().length &&
          gallery().selectSlide(pick(slideIds()), next() < 0.5),
        () =>
          gallery().reorderSelectedSlides(
            Math.floor(next() * (slideIds().length + 1))
          ),
      ];

      for (let step = 0; step < 60; step++) {
        const roll = next();
        if (roll < 0.15) {
          undo();
          position = Math.max(0, position - 1);
        } else if (roll < 0.25) {
          redo();
          position = Math.min(timeline.length - 1, position + 1);
        } else {
          pick(operations)();
          if (!sameAsTimeline()) {
            timeline.splice(position + 1);
            timeline.push(currentDocument());
            position++;
          }
        }
        expect(sameAsTimeline()).toBe(true);
      }

      while (position > 0) {
        undo();
        position--;
        expect(sameAsTimeline()).toBe(true);
      }
      expect(undoLabel()).toBeNull();
      while (position < timeline.length - 1) {
        redo();
        position++;
        expect(sameAsTimeline()).toBe(true);
      }
      expect(redoLabel()).toBeNull();
    }
  );
});

describe("development check", () => {
  it("reports a change to the document that bypasses the history", () => {
    const consoleError = vi.mocked(console.error);
    consoleError.mockImplementation(() => {});
    useGalleryStore.setState({ slides: [] });
    expect(consoleError).toHaveBeenCalledOnce();
    consoleError.mockClear();
  });
});
