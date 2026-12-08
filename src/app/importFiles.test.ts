import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Photo } from "@/types";

import { replaceDocument } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { createPhotoFromFile } from "@/utils/photoUtils";

import { importFiles } from "./importFiles";
import { useWorkspace } from "./workspace";

vi.hoisted(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
});

vi.mock("@/utils/photoUtils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/photoUtils")>()),
  createPhotoFromFile: vi.fn(async (file: File): Promise<Photo> => {
    if (file.name.startsWith("broken")) throw new Error("unreadable");
    return {
      aspectRatio: 1,
      file,
      height: 10,
      id: file.name,
      kind: "image",
      thumbnail: "",
      url: `blob:${file.name}`,
      width: 10,
    };
  }),
}));

describe("importFiles", () => {
  beforeEach(() => {
    replaceDocument({ photos: {}, slides: [] });
    useWorkspace.setState({ importFailures: [] });
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists files of the wrong type and files that could not be read", async () => {
    await importFiles([
      new File(["a"], "a.jpg", { type: "image/jpeg" }),
      new File(["n"], "notes.txt", { type: "text/plain" }),
      new File(["b"], "broken.png", { type: "image/png" }),
    ]);
    expect(useWorkspace.getState().importFailures).toEqual([
      "notes.txt",
      "broken.png",
    ]);
    expect(Object.keys(useGalleryStore.getState().photos)).toEqual(["a.jpg"]);
  });

  it("imports HEIC photos that have no MIME type", async () => {
    const photo = new File(["h"], "IMG_0001.HEIC", { type: "" });
    await importFiles([photo]);
    expect(createPhotoFromFile).toHaveBeenCalledWith(photo);
    expect(useWorkspace.getState().importFailures).toEqual([]);
  });
});
