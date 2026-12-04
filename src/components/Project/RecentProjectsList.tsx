import { FileVideo, X } from "lucide-react";
import { useState } from "react";

import { documentDisplayName } from "@/project/documentStore";
import { supportsFilePickers } from "@/project/fileAccess";
import {
  forgetRecentProject,
  openRecentProject,
  type RecentProject,
  useRecentProjects,
} from "@/project/recentProjects";

import type { OpenedProjectFile } from "./LoadProjectDialog";

const RELATIVE_TIME = new Intl.RelativeTimeFormat(undefined, {
  numeric: "auto",
});
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60 * 1000],
  ["month", 30 * 24 * 60 * 60 * 1000],
  ["week", 7 * 24 * 60 * 60 * 1000],
  ["day", 24 * 60 * 60 * 1000],
  ["hour", 60 * 60 * 1000],
  ["minute", 60 * 1000],
];

interface RecentProjectsListProps {
  onOpen: (project: OpenedProjectFile) => void;
}

export function RecentProjectsList({ onOpen }: RecentProjectsListProps) {
  const entries = useRecentProjects((state) => state.entries);
  const [error, setError] = useState<null | string>(null);

  if (!supportsFilePickers() || entries.length === 0) return null;

  const handleOpen = async (entry: RecentProject) => {
    setError(null);
    try {
      onOpen(await openRecentProject(entry));
    } catch (openError) {
      setError(
        openError instanceof Error ? openError.message : "Could not open file"
      );
    }
  };

  return (
    <div className="space-y-1 text-left">
      <h3 className="text-muted-foreground px-2 text-xs font-medium">
        Recent projects
      </h3>
      <ul className="space-y-0.5">
        {entries.map((entry) => (
          <li className="group flex items-center gap-1" key={entry.id}>
            <button
              className="hover:bg-accent flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left"
              onClick={() => handleOpen(entry)}
              type="button"
            >
              <FileVideo className="text-muted-foreground h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">
                  {documentDisplayName(entry.name)}
                </span>
                <span className="text-muted-foreground block text-xs">
                  {formatOpenedAt(entry.openedAt)}
                </span>
              </span>
            </button>
            <button
              aria-label={`Remove ${documentDisplayName(entry.name)} from recent projects`}
              className="text-muted-foreground hover:text-foreground rounded p-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
              onClick={() => void forgetRecentProject(entry.id)}
              type="button"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="px-2 text-xs text-red-500">{error}</p>}
    </div>
  );
}

function formatOpenedAt(openedAt: number): string {
  const elapsed = openedAt - Date.now();
  for (const [unit, size] of UNITS) {
    if (Math.abs(elapsed) >= size) {
      return RELATIVE_TIME.format(Math.round(elapsed / size), unit);
    }
  }
  return "Just now";
}
