import { describe, expect, it } from "vitest";

import { hasRoomFor, isQuotaExceeded } from "./storageSpace";

describe("hasRoomFor", () => {
  it("fits a write that the remaining quota covers", () => {
    expect(hasRoomFor({ quota: 1000, usage: 400 }, 600)).toBe(true);
  });

  it("refuses a write larger than the remaining quota", () => {
    expect(hasRoomFor({ quota: 1000, usage: 400 }, 601)).toBe(false);
  });

  it("assumes room when the browser gives no estimate", () => {
    expect(hasRoomFor(undefined, 10_000)).toBe(true);
    expect(hasRoomFor({ usage: 400 }, 10_000)).toBe(true);
    expect(hasRoomFor({ quota: 1000 }, 10_000)).toBe(true);
  });

  it("always fits an empty write", () => {
    expect(hasRoomFor({ quota: 1000, usage: 1000 }, 0)).toBe(true);
  });
});

describe("isQuotaExceeded", () => {
  it("recognises a quota error", () => {
    expect(
      isQuotaExceeded(new DOMException("full", "QuotaExceededError"))
    ).toBe(true);
  });

  it("ignores other errors", () => {
    expect(isQuotaExceeded(new DOMException("gone", "NotFoundError"))).toBe(
      false
    );
    expect(isQuotaExceeded(new Error("QuotaExceededError"))).toBe(false);
  });
});
