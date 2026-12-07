import { describe, expect, it } from "vitest";

import { gridWindow } from "./gridWindow";

describe("gridWindow", () => {
  const grid = { columns: 3, count: 100, overscan: 1, rowHeight: 50 };

  it("covers the rows in view and one more on each side", () => {
    expect(gridWindow({ ...grid, viewBottom: 260, viewTop: 110 })).toEqual({
      endRow: 7,
      startRow: 1,
    });
  });

  it("stops at the first and the last row", () => {
    expect(gridWindow({ ...grid, viewBottom: 40, viewTop: -500 })).toEqual({
      endRow: 2,
      startRow: 0,
    });
    expect(gridWindow({ ...grid, viewBottom: 99_999, viewTop: 1600 })).toEqual({
      endRow: 34,
      startRow: 31,
    });
  });

  it("is empty when the grid is not measured", () => {
    expect(
      gridWindow({ ...grid, rowHeight: 0, viewBottom: 100, viewTop: 0 })
    ).toEqual({ endRow: 0, startRow: 0 });
  });
});
