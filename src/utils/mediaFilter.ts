import type { Photo } from "@/types";

import { isVideo } from "./clipTiming";

export type MediaFilter = "all" | "photos" | "unused" | "videos";
export interface MediaQuery {
  filter: MediaFilter;
  search: string;
  sort: MediaSort;
}

export type MediaSort = "added" | "name" | "taken";

export const ALL_MEDIA: MediaQuery = {
  filter: "all",
  search: "",
  sort: "added",
};

export function filterMedia(
  photos: Photo[],
  query: MediaQuery,
  usedIds: ReadonlySet<string>
): Photo[] {
  const search = query.search.trim().toLowerCase();
  const kept = photos.filter((photo) => {
    if (search && !photo.file.name.toLowerCase().includes(search)) return false;
    switch (query.filter) {
      case "all":
        return true;
      case "photos":
        return !isVideo(photo);
      case "unused":
        return !usedIds.has(photo.id);
      case "videos":
        return isVideo(photo);
    }
  });
  if (query.sort === "name") {
    return kept.sort((a, b) =>
      a.file.name.localeCompare(b.file.name, undefined, { numeric: true })
    );
  }
  if (query.sort === "taken") {
    // Media without a date goes last, in the order it was added.
    return kept.sort(
      (a, b) => (a.takenAt ?? Infinity) - (b.takenAt ?? Infinity)
    );
  }
  return kept;
}

export function isFiltered(query: MediaQuery): boolean {
  return query.filter !== "all" || query.search.trim() !== "";
}
