import { describe, expect, it } from "vitest";

import { captionBoxColor } from "./drawCaption";

describe("captionBoxColor", () => {
  it("puts light text on a dark box", () => {
    expect(captionBoxColor("#ffffff")).toBe("rgba(0, 0, 0, 0.45)");
    expect(captionBoxColor("#facc15")).toBe("rgba(0, 0, 0, 0.45)");
  });

  it("puts dark text on a light box", () => {
    expect(captionBoxColor("#1f2937")).toBe("rgba(255, 255, 255, 0.75)");
    expect(captionBoxColor("#000")).toBe("rgba(255, 255, 255, 0.75)");
  });

  it("uses a dark box for colors it cannot read", () => {
    expect(captionBoxColor("tomato")).toBe("rgba(0, 0, 0, 0.45)");
  });
});
