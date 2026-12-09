import { beforeAll, describe, expect, it, vi } from "vitest";

import type { Photo } from "@/types";

import { makeTestPhoto } from "@/test/renderParity";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";
import { StoredZip } from "@/utils/storedZip";

import { startAutosave } from "./autosave";
import { openProject } from "./openProject";
import { serializePhoto, serializeProject } from "./serialize";
import { PROJECT_FILE_VERSION } from "./types";

async function projectHandle(name: string, data: Blob) {
  const root = await navigator.storage.getDirectory();
  const handle = await root.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(data);
  await writable.close();
  return handle;
}

async function sessionPhotoIds(): Promise<string[]> {
  const root = await navigator.storage.getDirectory();
  const session = await (
    await root.getDirectoryHandle("sessions")
  ).getDirectoryHandle(sessionStorage.getItem("gallery-session-id")!);
  const ids: string[] = [];
  for await (const id of (await session.getDirectoryHandle("photos")).keys()) {
    ids.push(id);
  }
  return ids;
}

let photo: Photo;

beforeAll(async () => {
  await startAutosave({ fresh: true });
  photo = await makeTestPhoto("opened", 64, 48);
});

describe("an opened project", () => {
  it("keeps its photos readable after a save replaces the project file", async () => {
    const handle = await projectHandle(
      "opened.gallery",
      await serializeProject({
        audioTracks: [],
        photos: { [photo.id]: photo },
        settings: DEFAULT_PROJECT_SETTINGS,
        slides: [],
      })
    );

    const loaded = await openProject(await handle.getFile(), handle);
    const writable = await handle.createWritable();
    await writable.write("a later save");
    await writable.close();

    expect(await sessionPhotoIds()).toContain(photo.id);
    expect(
      new Uint8Array(await loaded.photos[photo.id].file.arrayBuffer())
    ).toEqual(new Uint8Array(await photo.file.arrayBuffer()));
  });

  it("reuses the media that the session holds when it opens again", async () => {
    const project = await serializeProject({
      audioTracks: [],
      photos: { [photo.id]: photo },
      settings: DEFAULT_PROJECT_SETTINGS,
      slides: [],
    });
    await openProject(new File([project], "first.gallery"), null);
    const write = vi.spyOn(FileSystemFileHandle.prototype, "createWritable");

    const loaded = await openProject(
      new File([project], "again.gallery"),
      null
    );
    write.mockRestore();

    expect(
      write.mock.contexts.map((handle) => (handle as FileSystemFileHandle).name)
    ).not.toContain(photo.id);
    expect(
      new Uint8Array(await loaded.photos[photo.id].file.arrayBuffer())
    ).toEqual(new Uint8Array(await photo.file.arrayBuffer()));
  });

  it("opens with the media outside the session when the storage is full", async () => {
    const full = { ...photo, id: "no-room" };
    const project = await serializeProject({
      audioTracks: [],
      photos: { [full.id]: full },
      settings: DEFAULT_PROJECT_SETTINGS,
      slides: [],
    });
    vi.spyOn(
      FileSystemFileHandle.prototype,
      "createWritable"
    ).mockRejectedValue(new DOMException("Full", "QuotaExceededError"));

    const loaded = await openProject(new File([project], "full.gallery"), null);
    vi.restoreAllMocks();

    expect(await sessionPhotoIds()).not.toContain(full.id);
    expect(
      new Uint8Array(await loaded.photos[full.id].file.arrayBuffer())
    ).toEqual(new Uint8Array(await photo.file.arrayBuffer()));
  });

  it("removes the media it stored when the project fails to open", async () => {
    const missing = { ...photo, id: "missing" };
    const kept = { ...photo, id: "stored-then-removed" };
    const zip = new StoredZip();
    await zip.add(
      "project.json",
      JSON.stringify({
        audioTracks: [],
        createdAt: new Date().toISOString(),
        photos: [serializePhoto(kept), serializePhoto(missing)],
        settings: DEFAULT_PROJECT_SETTINGS,
        slides: [],
        updatedAt: new Date().toISOString(),
        version: PROJECT_FILE_VERSION,
      })
    );
    await zip.add(`photos/${kept.id}.png`, photo.file);
    const file = new File([zip.finish()], "broken.gallery");

    await expect(openProject(file, null)).rejects.toThrow(
      "Missing photo file for missing"
    );
    expect(await sessionPhotoIds()).not.toContain(kept.id);
  });
});
