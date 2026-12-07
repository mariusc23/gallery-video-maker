import { describe, expect, it } from "vitest";

import { makeAudioTrack } from "@/test/fixtures";

import { draggedTrack } from "./trackDrag";

describe("draggedTrack", () => {
  it("moves the song along the timeline", () => {
    const track = makeAudioTrack("a", 60, { startTime: 5 });
    expect(draggedTrack(track, "move", 2.5)).toEqual({ startTime: 7.5 });
    expect(draggedTrack(track, "move", -3)).toEqual({ startTime: 2 });
  });

  it("does not move the song before the start of the video", () => {
    const track = makeAudioTrack("a", 60, { startTime: 5 });
    expect(draggedTrack(track, "move", -20)).toEqual({ startTime: 0 });
  });

  it("keeps the song in place on the timeline when the start is trimmed", () => {
    const track = makeAudioTrack("a", 60, { startTime: 5, trimStart: 10 });
    expect(draggedTrack(track, "trimStart", 4)).toEqual({
      startTime: 9,
      trimStart: 14,
    });
    expect(draggedTrack(track, "trimStart", -2)).toEqual({
      startTime: 3,
      trimStart: 8,
    });
  });

  it("stops the start trim at the start of the song", () => {
    const track = makeAudioTrack("a", 60, { startTime: 20, trimStart: 3 });
    expect(draggedTrack(track, "trimStart", -10)).toEqual({
      startTime: 17,
      trimStart: 0,
    });
  });

  it("stops the start trim at the start of the video", () => {
    const track = makeAudioTrack("a", 60, { startTime: 2, trimStart: 10 });
    expect(draggedTrack(track, "trimStart", -10)).toEqual({
      startTime: 0,
      trimStart: 8,
    });
  });

  it("keeps at least one second when the start is trimmed", () => {
    const track = makeAudioTrack("a", 60, { trimEnd: 20, trimStart: 10 });
    expect(draggedTrack(track, "trimStart", 30)).toEqual({
      startTime: 9,
      trimStart: 19,
    });
  });

  it("trims the end of the song", () => {
    const track = makeAudioTrack("a", 60, { trimEnd: 40 });
    expect(draggedTrack(track, "trimEnd", -5)).toEqual({ trimEnd: 35 });
    expect(draggedTrack(track, "trimEnd", 5)).toEqual({ trimEnd: 45 });
  });

  it("clears the end trim at the end of the song", () => {
    const track = makeAudioTrack("a", 60, { trimEnd: 50 });
    expect(draggedTrack(track, "trimEnd", 30)).toEqual({ trimEnd: undefined });
  });

  it("keeps at least one second when the end is trimmed", () => {
    const track = makeAudioTrack("a", 60, { trimStart: 10 });
    expect(draggedTrack(track, "trimEnd", -100)).toEqual({ trimEnd: 11 });
  });

  it("does not trim a song shorter than one second", () => {
    const track = makeAudioTrack("a", 0.5);
    expect(draggedTrack(track, "trimEnd", -1)).toEqual({
      trimEnd: undefined,
    });
    expect(draggedTrack(track, "trimStart", 1)).toEqual({
      startTime: 0,
      trimStart: 0,
    });
  });
});
