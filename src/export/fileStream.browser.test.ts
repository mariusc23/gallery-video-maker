import { afterEach, describe, expect, it, vi } from "vitest";

import { scratchFileSizes } from "@/test/scratch";

import { openScratchStore } from "./fileStream";

const TWO_HOURS = 2 * 60 * 60 * 1000;

async function entryNames(parent: string): Promise<string[]> {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(parent, { create: true });
  const names: string[] = [];
  for await (const name of dir.keys()) names.push(name);
  return names;
}

function holdLock(name: string): Promise<() => void> {
  return new Promise((acquired) => {
    void navigator.locks.request(
      name,
      () => new Promise<void>((release) => acquired(release))
    );
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the scratch store of an export", () => {
  it("removes old directories that no export holds and keeps the others", async () => {
    const root = await navigator.storage.getDirectory();
    const parent = await root.getDirectoryHandle("final-cut-media", {
      create: true,
    });
    const old = `${Date.now() - TWO_HOURS}-old`;
    const held = `${Date.now() - TWO_HOURS}-held`;
    const recent = `${Date.now()}-recent`;
    for (const name of [old, held, recent]) {
      await parent.getDirectoryHandle(name, { create: true });
    }
    const release = await holdLock(`gallery-export:${held}`);

    const store = await openScratchStore();
    const names = await entryNames("final-cut-media");
    store.release();
    release();

    expect(names).toContain(held);
    expect(names).toContain(recent);
    expect(names).not.toContain(old);
  });

  it("keeps the media in memory when the private file system fails", async () => {
    vi.spyOn(navigator.storage, "getDirectory").mockRejectedValue(
      new DOMException("Denied", "SecurityError")
    );
    const blob = new Blob(["crop"]);

    const store = await openScratchStore();

    expect(await store.put(blob)).toBe(blob);
  });

  it("keeps the media in memory and no partial file when a write fails", async () => {
    const store = await openScratchStore();
    const before = await scratchFileSizes("final-cut-media");
    vi.spyOn(
      FileSystemFileHandle.prototype,
      "createWritable"
    ).mockRejectedValue(new DOMException("Full", "QuotaExceededError"));
    const blob = new Blob(["crop"]);

    const kept = await store.put(blob);
    store.release();

    expect(kept).toBe(blob);
    expect(await scratchFileSizes("final-cut-media")).toEqual(before);
  });
});
