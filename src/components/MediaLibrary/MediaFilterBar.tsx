import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  isFiltered,
  type MediaFilter,
  type MediaQuery,
  type MediaSort,
} from "@/utils/mediaFilter";

const FILTERS: { label: string; value: MediaFilter }[] = [
  { label: "All", value: "all" },
  { label: "Unused", value: "unused" },
  { label: "Photos", value: "photos" },
  { label: "Videos", value: "videos" },
];

const SORTS: { label: string; value: MediaSort }[] = [
  { label: "Date added", value: "added" },
  { label: "Date taken", value: "taken" },
  { label: "Name", value: "name" },
];

interface MediaFilterBarProps {
  onChange: (query: MediaQuery) => void;
  query: MediaQuery;
  shownCount: number;
  totalCount: number;
}

export function MediaFilterBar({
  onChange,
  query,
  shownCount,
  totalCount,
}: MediaFilterBarProps) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2" />
          <Input
            aria-label="Search media by file name"
            className="h-8 pr-7 pl-7 text-xs"
            onChange={(event) =>
              onChange({ ...query, search: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === "Escape" && query.search) {
                event.stopPropagation();
                onChange({ ...query, search: "" });
              }
            }}
            placeholder="Search"
            value={query.search}
          />
          {query.search && (
            <button
              aria-label="Clear search"
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1.5 -translate-y-1/2"
              onClick={() => onChange({ ...query, search: "" })}
              type="button"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <Select
          onValueChange={(sort) =>
            onChange({ ...query, sort: sort as MediaSort })
          }
          value={query.sort}
        >
          <SelectTrigger aria-label="Sort media" className="w-32" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((sort) => (
              <SelectItem key={sort.value} value={sort.value}>
                {sort.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <SegmentedControl
        aria-label="Show media"
        onChange={(filter) => onChange({ ...query, filter })}
        options={FILTERS}
        value={query.filter}
      />
      {isFiltered(query) && (
        <p className="text-muted-foreground text-xs">
          {shownCount === 0
            ? "No media matches."
            : `Showing ${shownCount} of ${totalCount}`}
        </p>
      )}
    </div>
  );
}
