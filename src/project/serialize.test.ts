import { describe, expect, it, vi } from "vitest";

import { makeAudioTrack, makePhoto } from "@/test/fixtures";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";
import { StoredZip } from "@/utils/storedZip";

import { deserializeProject, restorePhotoMetadata } from "./deserialize";
import {
  type ProjectWritable,
  serializePhoto,
  serializeProject,
  serializeProjectTo,
} from "./serialize";

function fakeWritable(failAfterWrites = Infinity) {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const state = { inFlight: 0, maxInFlight: 0 };
  const writable = {
    abort: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    write: vi.fn(async (chunk: Uint8Array<ArrayBuffer>) => {
      state.inFlight++;
      state.maxInFlight = Math.max(state.maxInFlight, state.inFlight);
      await new Promise((resolve) => setTimeout(resolve, 0));
      state.inFlight--;
      if (chunks.length >= failAfterWrites) throw new Error("Disk full");
      chunks.push(chunk.slice());
    }),
  } satisfies ProjectWritable;
  return { chunks, state, writable };
}

function photoWithBytes(id: string, bytes: Uint8Array<ArrayBuffer>) {
  const file = new File([bytes], `${id}.mp4`, { type: "video/mp4" });
  return {
    ...makePhoto(id),
    file,
    kind: "video" as const,
    thumbnail: "data:image/jpeg;base64,AAAA",
    url: URL.createObjectURL(file),
  };
}

describe("project files", () => {
  it("keep audio tracks and settings across a save and a load", async () => {
    const track = makeAudioTrack("a1", 42, {
      beats: [0.5, 1, 1.5],
      fadeOut: 2,
      file: new File(["sound"], "song.mp3", { type: "audio/mpeg" }),
      volume: 0.7,
    });
    const settings = {
      ...DEFAULT_PROJECT_SETTINGS,
      aspectRatio: "9:16" as const,
    };
    const blob = await serializeProject({
      audioTracks: [track],
      photos: {},
      settings,
      slides: [],
    });

    const loaded = await deserializeProject(new File([blob], "p.gallery"));

    expect(loaded.settings).toEqual(settings);
    expect(loaded.audioTracks).toHaveLength(1);
    const [restored] = loaded.audioTracks;
    expect(restored).toMatchObject({
      beats: [0.5, 1, 1.5],
      duration: 42,
      fadeOut: 2,
      id: "a1",
      volume: 0.7,
    });
    expect(restored.file.name).toBe("song.mp3");
    expect(await restored.file.text()).toBe("sound");
  });

  it("keep photo metadata from import", () => {
    const photo = {
      ...makePhoto("p1"),
      faces: [{ height: 0.2, width: 0.1, x: 0.4, y: 0.3 }],
      hash: "ff00ff00ff00ff00",
      location: { latitude: 45.5, longitude: -122.6 },
      sharpness: 312.5,
      subject: { x: 0.2, y: 0.7 },
      takenAt: Date.UTC(2026, 6, 4, 12),
    };
    expect(restorePhotoMetadata(serializePhoto(photo))).toMatchObject({
      faces: photo.faces,
      hash: photo.hash,
      location: photo.location,
      sharpness: photo.sharpness,
      subject: photo.subject,
      takenAt: photo.takenAt,
    });
  });

  it("stream a save to a writable that loads back the same media", async () => {
    const bytes = new Uint8Array(300_000).map((_, i) => (i * 31) % 251);
    const photo = photoWithBytes("v1", bytes);
    const track = makeAudioTrack("a1", 12, {
      file: new File(["sound"], "song.mp3", { type: "audio/mpeg" }),
    });
    const { chunks, state, writable } = fakeWritable();
    const progress = vi.fn();

    await serializeProjectTo(
      writable,
      {
        audioTracks: [track],
        photos: { [photo.id]: photo },
        settings: DEFAULT_PROJECT_SETTINGS,
        slides: [],
      },
      progress
    );
    URL.revokeObjectURL(photo.url);

    expect(writable.close).toHaveBeenCalledOnce();
    expect(writable.abort).not.toHaveBeenCalled();
    expect(writable.write.mock.calls.length).toBeGreaterThan(2);
    expect(state.maxInFlight).toBe(1);
    const written = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
    const total = bytes.byteLength + track.file.size + written;
    expect(progress).toHaveBeenLastCalledWith({
      current: total,
      status: "serializing",
      total,
    });

    const loaded = await deserializeProject(new File(chunks, "p.gallery"));
    const restored = loaded.photos.v1;
    expect(restored.kind).toBe("video");
    expect(restored.thumbnail).toBe(photo.thumbnail);
    expect(new Uint8Array(await restored.file.arrayBuffer())).toEqual(bytes);
    expect(await loaded.audioTracks[0].file.text()).toBe("sound");
    URL.revokeObjectURL(restored.url);
  });

  it("abort the writable and do not close it when a write fails", async () => {
    const photo = photoWithBytes("v1", new Uint8Array(300_000));
    const { chunks, writable } = fakeWritable(4);

    await expect(
      serializeProjectTo(writable, {
        audioTracks: [],
        photos: { [photo.id]: photo },
        settings: DEFAULT_PROJECT_SETTINGS,
        slides: [],
      })
    ).rejects.toThrow("Disk full");
    URL.revokeObjectURL(photo.url);

    expect(chunks).toHaveLength(4);
    expect(writable.abort).toHaveBeenCalledOnce();
    expect(writable.close).not.toHaveBeenCalled();
  });

  it("abort the writable when the zip can not be read while it is written", async () => {
    const photo = photoWithBytes("v1", new Uint8Array(10));
    URL.revokeObjectURL(photo.url);
    const unreadable = new Blob(["zip"]);
    vi.spyOn(unreadable, "stream").mockReturnValue(
      new ReadableStream({
        pull(controller) {
          controller.error(new Error("File changed"));
        },
      })
    );
    vi.spyOn(StoredZip.prototype, "finish").mockReturnValue(unreadable);
    const { writable } = fakeWritable();

    await expect(
      serializeProjectTo(writable, {
        audioTracks: [],
        photos: { [photo.id]: photo },
        settings: DEFAULT_PROJECT_SETTINGS,
        slides: [],
      })
    ).rejects.toThrow("File changed");
    vi.restoreAllMocks();

    expect(writable.abort).toHaveBeenCalledOnce();
    expect(writable.close).not.toHaveBeenCalled();
  });

  it("abort the writable when a photo can not be read", async () => {
    const photo = photoWithBytes("v1", new Uint8Array(10));
    URL.revokeObjectURL(photo.url);
    vi.spyOn(photo.file, "stream").mockReturnValue(
      new ReadableStream({
        pull(controller) {
          controller.error(new Error("File moved"));
        },
      })
    );
    const { writable } = fakeWritable();

    await expect(
      serializeProjectTo(writable, {
        audioTracks: [],
        photos: { [photo.id]: photo },
        settings: DEFAULT_PROJECT_SETTINGS,
        slides: [],
      })
    ).rejects.toThrow();

    expect(writable.abort).toHaveBeenCalledOnce();
    expect(writable.close).not.toHaveBeenCalled();
  });
});
