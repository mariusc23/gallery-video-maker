import { describe, expect, it } from "vitest";

import { DEFAULT_PROJECT_SETTINGS } from "@/types";

import { MAX_BEAT_PULSE, resolveSettings } from "./projectSettings";

describe("resolveSettings", () => {
  it("uses the defaults when there are no settings", () => {
    expect(resolveSettings(undefined)).toEqual(DEFAULT_PROJECT_SETTINGS);
  });

  it("keeps valid settings", () => {
    const settings = {
      aspectRatio: "9:16",
      backdrop: "blur",
      backgroundColor: "#fff7ed",
      beatPulse: 0.04,
      captionStyle: {
        background: true,
        color: "#1f2937",
        fontFamily: "Georgia, serif",
        scale: 1.2,
        shadow: false,
      },
      collageGap: 0.02,
      cornerRadius: 0.05,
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

  it("keeps spacing, corners and pulse inside their ranges", () => {
    const resolved = resolveSettings({
      backdrop: "mirror",
      beatPulse: 5,
      collageGap: -1,
      cornerRadius: Number.NaN,
    });
    expect(resolved).toMatchObject({
      backdrop: "color",
      beatPulse: MAX_BEAT_PULSE,
      collageGap: 0,
      cornerRadius: 0,
    });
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
