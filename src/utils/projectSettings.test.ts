import { describe, expect, it } from "vitest";

import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import { resolveSettings } from "./projectSettings";

describe("resolveSettings", () => {
  it("uses the defaults when there are no settings", () => {
    expect(resolveSettings(undefined)).toEqual(DEFAULT_PROJECT_SETTINGS);
  });

  it("keeps valid settings", () => {
    const settings = {
      aspectRatio: "9:16",
      backgroundColor: "#fff7ed",
      captionStyle: {
        background: true,
        color: "#1f2937",
        fontFamily: "Georgia, serif",
        scale: 1.2,
        shadow: false,
      },
      themeId: "playful",
    };
    expect(resolveSettings(settings)).toEqual(settings);
  });

  it("replaces damaged fields with defaults", () => {
    const resolved = resolveSettings({
      aspectRatio: "4:3",
      backgroundColor: 7,
      captionStyle: null,
    });
    expect(resolved).toEqual(DEFAULT_PROJECT_SETTINGS);
  });

  it("fills in caption style fields that are missing or invalid", () => {
    const resolved = resolveSettings({
      captionStyle: { color: "#ff0000", scale: "big" },
    });
    expect(resolved.captionStyle).toEqual({
      ...DEFAULT_PROJECT_SETTINGS.captionStyle,
      color: "#ff0000",
    });
  });
});
