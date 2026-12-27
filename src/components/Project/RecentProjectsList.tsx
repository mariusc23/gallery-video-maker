import { Button } from "@mariusc23/react/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  ItemTrigger,
} from "@mariusc23/react/item";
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
import { formatOpenedAt } from "@/utils/relativeTime";

import type { OpenedProjectFile } from "./LoadProjectDialog";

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
      <ItemGroup role="list">
        {entries.map((entry) => (
          <Item
            className="flex-nowrap px-2 py-1.5"
            key={entry.id}
            role="listitem"
            size="sm"
          >
            <ItemTrigger onClick={() => handleOpen(entry)}>
              <ItemMedia>
                <FileVideo className="text-muted-foreground size-4" />
              </ItemMedia>
              <ItemContent className="gap-0.5">
                <ItemTitle>
                  <span className="truncate">
                    {documentDisplayName(entry.name)}
                  </span>
                </ItemTitle>
                <ItemDescription className="text-xs">
                  {formatOpenedAt(entry.openedAt)}
                </ItemDescription>
              </ItemContent>
            </ItemTrigger>
            <ItemActions>
              <Button
                aria-label={`Remove ${documentDisplayName(entry.name)} from recent projects`}
                onClick={() => void forgetRecentProject(entry.id)}
                size="icon-xs"
                variant="ghost"
              >
                <X />
              </Button>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
      {error && <p className="text-destructive px-2 text-xs">{error}</p>}
    </div>
  );
}
