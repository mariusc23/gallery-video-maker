import { describe, expect, it } from "vitest";

import { checkPreset, EXPORT_PRESETS, findPreset } from "./presets";

const preset = (id: string) => findPreset(id)!;

describe("export presets", () => {
  it("have unique ids", () => {
    expect(new Set(EXPORT_PRESETS.map((p) => p.id)).size).toBe(
      EXPORT_PRESETS.length
    );
  });
});

describe("checkPreset", () => {
  it("notes a frame that does not match the preset", () => {
    const check = checkPreset(
      preset("reels"),
      { aspectRatio: "16:9", durationSeconds: 30 },
      0
    );
    expect(check.frameMismatch).toBe(true);
  });

  it("notes a video longer than the platform plays", () => {
    const project = { aspectRatio: "9:16" as const, durationSeconds: 120 };
    expect(
      checkPreset(preset("whatsapp-status"), project, 0).lengthNote
    ).toMatch(/90 seconds/);
    expect(checkPreset(preset("reels"), project, 0).lengthNote).toBeUndefined();
  });

  it("lowers the bitrate so that the file fits the size limit", () => {
    const { maxBitrate } = checkPreset(
      preset("whatsapp-chat"),
      { aspectRatio: "16:9", durationSeconds: 300 },
      192_000
    );
    const bytes = ((maxBitrate! + 192_000) * 300) / 8;
    expect(bytes).toBeLessThan(64 * 1024 * 1024);
    expect(bytes).toBeGreaterThan(0.85 * 64 * 1024 * 1024);
  });

  it("sets no bitrate limit for platforms without a size limit", () => {
    const { maxBitrate } = checkPreset(
      preset("youtube"),
      { aspectRatio: "16:9", durationSeconds: 300 },
      192_000
    );
    expect(maxBitrate).toBeUndefined();
  });

  it("warns when the video is too long to fit the size limit", () => {
    const short = checkPreset(
      preset("whatsapp-chat"),
      { aspectRatio: "16:9", durationSeconds: 300 },
      192_000
    );
    const long = checkPreset(
      preset("whatsapp-chat"),
      { aspectRatio: "16:9", durationSeconds: 1800 },
      192_000
    );
    expect(short.sizeNote).toBeUndefined();
    expect(long.sizeNote).toMatch(/about 127 MB, more than the 64 MB/);
  });
});
