import { describe, expect, it } from "vitest";

import {
  clampSize,
  INSPECTOR_WIDTH,
  KEY_STEP,
  LARGE_KEY_STEP,
  PANEL_WIDTH,
  type PaneSize,
  parseLayout,
  sizeAfterDrag,
  sizeAfterKey,
  TIMELINE_HEIGHT,
} from "./panelSizes";

const limits: PaneSize = { default: 300, max: 400, min: 200 };

describe("clampSize", () => {
  it("keeps a size between the limits", () => {
    expect(clampSize(100, limits)).toBe(200);
    expect(clampSize(500, limits)).toBe(400);
    expect(clampSize(250, limits)).toBe(250);
  });

  it("rounds to whole pixels", () => {
    expect(clampSize(250.6, limits)).toBe(251);
  });
});

describe("sizeAfterDrag", () => {
  it("grows a pane before the separator as the separator moves forward", () => {
    expect(
      sizeAfterDrag({ delta: 40, limits, side: "before", start: 300 })
    ).toBe(340);
  });

  it("grows a pane after the separator as the separator moves back", () => {
    expect(
      sizeAfterDrag({ delta: -40, limits, side: "after", start: 300 })
    ).toBe(340);
  });

  it("stops at the limits", () => {
    expect(
      sizeAfterDrag({ delta: 500, limits, side: "before", start: 300 })
    ).toBe(400);
    expect(
      sizeAfterDrag({ delta: 500, limits, side: "after", start: 300 })
    ).toBe(200);
  });
});

describe("sizeAfterKey", () => {
  const base = {
    limits,
    orientation: "vertical" as const,
    shiftKey: false,
    side: "before" as const,
    size: 300,
  };

  it("moves a vertical separator with the left and right arrows", () => {
    expect(sizeAfterKey({ ...base, key: "ArrowRight" })).toBe(300 + KEY_STEP);
    expect(sizeAfterKey({ ...base, key: "ArrowLeft" })).toBe(300 - KEY_STEP);
    expect(sizeAfterKey({ ...base, key: "ArrowUp" })).toBeNull();
  });

  it("moves a horizontal separator with the up and down arrows", () => {
    const timeline = {
      ...base,
      orientation: "horizontal" as const,
      side: "after" as const,
    };
    expect(sizeAfterKey({ ...timeline, key: "ArrowUp" })).toBe(300 + KEY_STEP);
    expect(sizeAfterKey({ ...timeline, key: "ArrowDown" })).toBe(
      300 - KEY_STEP
    );
    expect(sizeAfterKey({ ...timeline, key: "ArrowLeft" })).toBeNull();
  });

  it("grows a pane after the separator when the separator moves toward it", () => {
    expect(sizeAfterKey({ ...base, key: "ArrowLeft", side: "after" })).toBe(
      300 + KEY_STEP
    );
  });

  it("takes a larger step with Shift", () => {
    expect(sizeAfterKey({ ...base, key: "ArrowRight", shiftKey: true })).toBe(
      300 + LARGE_KEY_STEP
    );
  });

  it("goes to the minimum with Home and the maximum with End", () => {
    expect(sizeAfterKey({ ...base, key: "Home" })).toBe(200);
    expect(sizeAfterKey({ ...base, key: "End" })).toBe(400);
  });

  it("stops at the limits", () => {
    expect(sizeAfterKey({ ...base, key: "ArrowRight", size: 395 })).toBe(400);
  });

  it("ignores other keys", () => {
    expect(sizeAfterKey({ ...base, key: "Enter" })).toBeNull();
  });
});

describe("parseLayout", () => {
  const defaults = {
    inspectorCollapsed: false,
    inspectorWidth: INSPECTOR_WIDTH.default,
    panelWidth: PANEL_WIDTH.default,
    timelineHeight: TIMELINE_HEIGHT.default,
  };

  it("uses the defaults when nothing is stored", () => {
    expect(parseLayout(null)).toEqual(defaults);
  });

  it("uses the defaults when the stored value is not valid JSON", () => {
    expect(parseLayout("{oops")).toEqual(defaults);
    expect(parseLayout('"text"')).toEqual(defaults);
  });

  it("reads a stored layout", () => {
    const layout = {
      inspectorCollapsed: true,
      inspectorWidth: 300,
      panelWidth: 400,
      timelineHeight: 180,
    };
    expect(parseLayout(JSON.stringify(layout))).toEqual(layout);
  });

  it("keeps stored sizes between the limits", () => {
    expect(
      parseLayout(JSON.stringify({ panelWidth: 5000, timelineHeight: 10 }))
    ).toMatchObject({
      panelWidth: PANEL_WIDTH.max,
      timelineHeight: TIMELINE_HEIGHT.min,
    });
  });

  it("replaces values of the wrong type with the defaults", () => {
    expect(
      parseLayout(
        JSON.stringify({ inspectorCollapsed: "yes", inspectorWidth: "wide" })
      )
    ).toEqual(defaults);
  });
});
