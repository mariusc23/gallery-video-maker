// Builds src/data/places.json from the GeoNames list of places with at least
// 15,000 people. GeoNames data is CC BY 4.0: https://www.geonames.org
import { writeFileSync } from "node:fs";
import { unzipSync } from "fflate";

const SOURCE = "https://download.geonames.org/export/dump/cities15000.zip";
// Sections of a city, such as a borough, would name the part of town rather
// than the town.
const SKIPPED_FEATURES = new Set(["PPLX", "PPLH", "PPLQ", "PPLW"]);
// GeoNames also lists districts such as "Paris 01 Louvre" or "Brooklyn" as
// towns. A place much smaller than a neighbour, near that neighbour's center,
// is taken to be such a district. Keep in step with src/utils/places.ts.
const BASE_REACH_KM = 4;
const REACH_PER_ROOT_THOUSAND = 0.45;
const DISTRICT_POPULATION_RATIO = 3;
const DISTRICT_REACH_SHARE = 0.5;

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`GeoNames answered ${response.status}`);
const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
const text = new TextDecoder().decode(files["cities15000.txt"]);

const all = [];
for (const line of text.split("\n")) {
  if (!line) continue;
  const fields = line.split("\t");
  const [, name, , , latitude, longitude, , feature, country] = fields;
  if (SKIPPED_FEATURES.has(feature)) continue;
  all.push({
    country,
    latitude: Number(latitude),
    longitude: Number(longitude),
    name,
    population: Number(fields[14]),
  });
}

const cells = new Map();
const cellOf = (place) =>
  `${Math.floor(place.latitude)}:${Math.floor(place.longitude)}`;
for (const place of all) {
  const key = cellOf(place);
  if (!cells.has(key)) cells.set(key, []);
  cells.get(key).push(place);
}

const reachKm = (place) =>
  BASE_REACH_KM + REACH_PER_ROOT_THOUSAND * Math.sqrt(place.population / 1000);

const isDistrict = (place) => {
  const row = Math.floor(place.latitude);
  const column = Math.floor(place.longitude);
  for (let dRow = -1; dRow <= 1; dRow++) {
    for (let dColumn = -2; dColumn <= 2; dColumn++) {
      for (const other of cells.get(`${row + dRow}:${column + dColumn}`) ??
        []) {
        if (
          other.country !== place.country ||
          other.population < DISTRICT_POPULATION_RATIO * place.population
        ) {
          continue;
        }
        if (distanceKm(place, other) < DISTRICT_REACH_SHARE * reachKm(other)) {
          return true;
        }
      }
    }
  }
  return false;
};

const countries = [];
const countryIndex = new Map();
const places = [];
for (const place of all) {
  if (isDistrict(place)) continue;
  if (!countryIndex.has(place.country)) {
    countryIndex.set(place.country, countries.length);
    countries.push(place.country);
  }
  places.push([
    place.name,
    countryIndex.get(place.country),
    Math.round(place.latitude * 100),
    Math.round(place.longitude * 100),
    Math.round(place.population / 1000),
  ]);
}

const output = {
  attribution: "GeoNames (CC BY 4.0), https://www.geonames.org",
  countries,
  fields: [
    "name",
    "country",
    "latitude×100",
    "longitude×100",
    "population/1000",
  ],
  places,
};
writeFileSync(
  new URL("../src/data/places.json", import.meta.url),
  JSON.stringify(output)
);
function distanceKm(a, b) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const dLatitude = toRadians(b.latitude - a.latitude);
  const dLongitude = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLatitude / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) *
      Math.cos(toRadians(b.latitude)) *
      Math.sin(dLongitude / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

console.log(`Wrote ${places.length} places in ${countries.length} countries`);
