import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@mariusc23/react/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mariusc23/react/select";
import { Search, X } from "lucide-react";

import { OptionSwitch } from "@/components/Layout/OptionSwitch";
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
        <InputGroup className="flex-1">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Search media by file name"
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
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                aria-label="Clear search"
                onClick={() => onChange({ ...query, search: "" })}
                size="icon-xs"
              >
                <X />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
        <Select
          items={SORTS}
          onValueChange={(sort) => sort && onChange({ ...query, sort })}
          value={query.sort}
        >
          <SelectTrigger aria-label="Sort media" className="w-32 min-w-0">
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
      <OptionSwitch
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
