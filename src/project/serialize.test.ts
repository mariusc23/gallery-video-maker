import { describe, expect, it } from "vitest";

import { makeAudioTrack, makePhoto } from "@/test/fixtures";
import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import { deserializeProject, restorePhotoMetadata } from "./deserialize";
import { serializePhoto, serializeProject } from "./serialize";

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
});
