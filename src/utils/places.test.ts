import { describe, expect, it } from "vitest";

import data from "@/data/places.json";

import { createPlaceLookup, type PlaceData, placeLabel } from "./places";

const lookup = createPlaceLookup(data as unknown as PlaceData);

describe("place lookup", () => {
  it.each([
    { expected: "Lisbon", location: { latitude: 38.7139, longitude: -9.1394 } },
    { expected: "Paris", location: { latitude: 48.8606, longitude: 2.3376 } },
    {
      expected: "Sydney",
      location: { latitude: -33.8568, longitude: 151.2153 },
    },
    {
      expected: "Reykjavík",
      location: { latitude: 64.1466, longitude: -21.9426 },
    },
  ])("names $expected", ({ expected, location }) => {
    expect(lookup(location)?.name).toBe(expected);
  });

  it("names the big city for a photo in one of its districts", () => {
    expect(lookup({ latitude: 40.6782, longitude: -73.9442 })?.name).toBe(
      "New York City"
    );
  });

  it("keeps a town near a big city that is not one of its districts", () => {
    expect(lookup({ latitude: 48.8049, longitude: 2.1204 })?.name).toBe(
      "Versailles"
    );
  });

  it("finds a place across the date line", () => {
    expect(lookup({ latitude: -18.13, longitude: 178.44 })?.country).toBe("FJ");
  });

  it("names nothing far from towns", () => {
    expect(lookup({ latitude: 0, longitude: -140 })).toBeUndefined();
  });
});

describe("placeLabel", () => {
  it("adds the country name when asked", () => {
    const place = { country: "PT", name: "Lisbon" };
    expect(placeLabel(place, false, "en")).toBe("Lisbon");
    expect(placeLabel(place, true, "en")).toBe("Lisbon, Portugal");
  });
});
