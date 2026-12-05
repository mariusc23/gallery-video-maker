import type { GeoLocation } from "@/types";

export interface Place {
  country: string; // ISO 3166 code
  name: string;
}

export interface PlaceData {
  countries: string[];
  places: [string, number, number, number, number][];
}

export type PlaceLookup = (location: GeoLocation) => Place | undefined;

const EARTH_RADIUS_KM = 6371;
const KM_PER_DEGREE = 111.2;
// A town reaches a few km past its center, and a city of millions tens of
// km, so a photo between a suburb and a big city takes the city's name. Keep
// in step with scripts/build-places.mjs.
const BASE_REACH_KM = 4;
const REACH_PER_ROOT_THOUSAND = 0.45;
const MAX_SEARCH_KM = 80;

let loading: null | Promise<PlaceLookup> = null;

export function createPlaceLookup(data: PlaceData): PlaceLookup {
  const cells = new Map<string, number[]>();
  data.places.forEach(([, , latitude, longitude], index) => {
    const key = cellKey(
      Math.floor(latitude / 100),
      Math.floor(longitude / 100)
    );
    const cell = cells.get(key);
    if (cell) {
      cell.push(index);
    } else {
      cells.set(key, [index]);
    }
  });

  return ({ latitude, longitude }) => {
    const row = Math.floor(latitude);
    const column = Math.floor(longitude);
    const cosine = Math.max(0.05, Math.cos((latitude * Math.PI) / 180));
    const columns = Math.ceil(MAX_SEARCH_KM / (KM_PER_DEGREE * cosine));
    let best: undefined | { index: number; score: number };
    for (let dRow = -1; dRow <= 1; dRow++) {
      for (let dColumn = -columns; dColumn <= columns; dColumn++) {
        const wrapped = ((column + dColumn + 540) % 360) - 180;
        for (const index of cells.get(cellKey(row + dRow, wrapped)) ?? []) {
          const [, , placeLatitude, placeLongitude, thousands] =
            data.places[index];
          const distance = distanceKm(
            latitude,
            longitude,
            placeLatitude / 100,
            placeLongitude / 100
          );
          const reach =
            BASE_REACH_KM + REACH_PER_ROOT_THOUSAND * Math.sqrt(thousands);
          const score = distance / reach;
          if (score <= 1.5 && (!best || score < best.score)) {
            best = { index, score };
          }
        }
      }
    }
    if (!best) return undefined;
    const [name, country] = data.places[best.index];
    return { country: data.countries[country], name };
  };
}

export function loadPlaceLookup(): Promise<PlaceLookup> {
  loading ??= import("@/data/places.json").then(
    (module) => createPlaceLookup(module.default as unknown as PlaceData),
    (error: unknown) => {
      loading = null;
      throw error;
    }
  );
  return loading;
}

export function placeLabel(
  place: Place,
  withCountry: boolean,
  locale?: string
): string {
  if (!withCountry) return place.name;
  const country =
    new Intl.DisplayNames(locale, { type: "region" }).of(place.country) ??
    place.country;
  return `${place.name}, ${country}`;
}

function cellKey(row: number, column: number): string {
  return `${row}:${column}`;
}

function distanceKm(
  latitudeA: number,
  longitudeA: number,
  latitudeB: number,
  longitudeB: number
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLatitude = toRadians(latitudeB - latitudeA);
  const dLongitude = toRadians(longitudeB - longitudeA);
  const a =
    Math.sin(dLatitude / 2) ** 2 +
    Math.cos(toRadians(latitudeA)) *
      Math.cos(toRadians(latitudeB)) *
      Math.sin(dLongitude / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}
